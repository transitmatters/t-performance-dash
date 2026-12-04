import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Setup {
  /** Whether the system setting is dark. */
  dark?: boolean;
  /** What localStorage holds under `tm-theme`, as zustand writes it. */
  saved?: { state: Record<string, unknown>; version: number };
  path?: string;
  /** localStorage throws on read, as it can in a sandboxed iframe. */
  storageThrows?: boolean;
}

/** A matchMedia whose answer can be flipped, firing `change` like a browser does. */
const fakeMedia = (dark: boolean) => {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  const setDark = (next: boolean) => {
    query.matches = next;
    listeners.forEach((listener) => listener());
  };
  return { matchMedia: () => query, setDark, listeners };
};

const stubBrowser = ({ dark = false, saved, path = '/', storageThrows }: Setup) => {
  const media = fakeMedia(dark);
  const storage = new Map<string, string>();
  if (saved) storage.set('tm-theme', JSON.stringify(saved));
  const localStorage = {
    getItem: (key: string) => {
      if (storageThrows) throw new Error('SecurityError');
      return storage.get(key) ?? null;
    },
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  const location = new URL(path, 'https://dashboard.transitmatters.org');
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', { matchMedia: media.matchMedia, location, localStorage });
  const readSaved = (): unknown => JSON.parse(storage.get('tm-theme') ?? 'null');
  return { media, localStorage, location, readSaved };
};

/** The store reads the browser when it loads, so load it fresh for each setup. */
const loadStore = async (setup: Setup) => {
  const browser = stubBrowser(setup);
  vi.resetModules();
  return { ...browser, ...(await import('./themeStore')) };
};

/** Runs index.html's pre-paint script and reports what it set on <html>. */
const runPrePaintScript = (setup: Setup) => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error('No inline script in index.html');
  const { media, localStorage, location } = stubBrowser(setup);
  const classes = new Set<string>();
  const attributes = new Set<string>();
  const document = {
    documentElement: {
      classList: { add: (name: string) => classes.add(name) },
      setAttribute: (name: string) => attributes.add(name),
    },
  };
  runInNewContext(script, {
    localStorage,
    location,
    window: { matchMedia: media.matchMedia },
    matchMedia: media.matchMedia,
    document,
    URLSearchParams,
  });
  return {
    theme: classes.has('dark') ? 'dark' : 'light',
    colorblind: attributes.has('data-colorblind'),
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const v0 = (theme: string, colorblind = false) => ({ state: { theme, colorblind }, version: 0 });
const v1 = (choice: string | null, colorblind = false) => ({
  state: { choice, colorblind },
  version: 1,
});

// Each case is checked against both the store and index.html's script, so the first paint matches.
const CASES: [string, Setup, { theme: string; colorblind?: boolean }][] = [
  ['follows a dark system setting with nothing saved', { dark: true }, { theme: 'dark' }],
  ['follows a light system setting with nothing saved', { dark: false }, { theme: 'light' }],
  [
    'keeps a saved light choice on a dark system',
    { dark: true, saved: v1('light') },
    { theme: 'light' },
  ],
  [
    'keeps a saved dark choice on a light system',
    { dark: false, saved: v1('dark') },
    { theme: 'dark' },
  ],
  [
    'follows the system when the saved choice is null',
    { dark: true, saved: v1(null) },
    { theme: 'dark' },
  ],
  ['keeps colorblind mode', { saved: v1(null, true) }, { theme: 'light', colorblind: true }],
  ['reads a version 0 dark as a choice', { dark: false, saved: v0('dark') }, { theme: 'dark' }],
  [
    'reads a version 0 light as no choice, since it was the default',
    { dark: true, saved: v0('light', true) },
    { theme: 'dark', colorblind: true },
  ],
  [
    'follows the system when localStorage throws',
    { dark: true, saved: v1('light'), storageThrows: true },
    { theme: 'dark' },
  ],
  [
    'gives an embed light without ?theme=dark, whatever the visitor has',
    { dark: true, saved: v1('dark'), path: '/embed/red/slowzones' },
    { theme: 'light' },
  ],
  [
    'gives an embed dark with ?theme=dark',
    { dark: false, saved: v1('light'), path: '/embed/red/slowzones?theme=dark' },
    { theme: 'dark' },
  ],
];

describe('useThemeStore', () => {
  it.each(CASES)('%s', async (_name, setup, expected) => {
    const { useThemeStore } = await loadStore(setup);
    const { theme, colorblind } = useThemeStore.getState();
    expect(theme).toBe(expected.theme);
    expect(colorblind).toBe(expected.colorblind ?? false);
  });

  it('tracks changes to the system setting while nothing is saved', async () => {
    const { useThemeStore, followSystemTheme, media, readSaved } = await loadStore({ dark: false });
    const stop = followSystemTheme();
    media.setDark(true);
    expect(useThemeStore.getState().theme).toBe('dark');
    media.setDark(false);
    expect(useThemeStore.getState().theme).toBe('light');
    expect(readSaved()).toEqual(v1(null));
    stop();
    expect(media.listeners.size).toBe(0);
  });

  it('keeps the toggle’s choice when the system setting changes', async () => {
    const { useThemeStore, followSystemTheme, media, readSaved } = await loadStore({ dark: true });
    followSystemTheme();
    useThemeStore.getState().toggle();
    expect(useThemeStore.getState().theme).toBe('light');
    expect(readSaved()).toEqual(v1('light'));
    media.setDark(false);
    media.setDark(true);
    expect(useThemeStore.getState().theme).toBe('light');
  });

  it('rewrites version 0 storage without the old theme key', async () => {
    const { readSaved } = await loadStore({ saved: v0('light', true) });
    expect(readSaved()).toEqual(v1(null, true));
  });
});

describe('index.html pre-paint script', () => {
  it.each(CASES)('%s', (_name, setup, expected) => {
    expect(runPrePaintScript(setup)).toEqual({
      theme: expected.theme,
      colorblind: expected.colorblind ?? false,
    });
  });
});
