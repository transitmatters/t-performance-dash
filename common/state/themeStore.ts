import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** The system's light/dark setting, or light where the browser can't say. */
const systemTheme = (): Theme =>
  typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';

/**
 * An embed's host page picks its theme with `?theme=dark` (light otherwise), not the visitor. Read
 * from the URL rather than the route so it holds from the first render. Embeds open their links in a
 * new tab, so the URL an embed loads with is the only one it has.
 */
const embedTheme = (): Theme | null => {
  if (typeof window === 'undefined' || !window.location.pathname.startsWith('/embed/')) return null;
  return new URLSearchParams(window.location.search).get('theme') === 'dark' ? 'dark' : 'light';
};

/** The theme in effect: an embed's, else the toggle's last choice, else the system setting. */
const resolveTheme = (choice: Theme | null): Theme => embedTheme() ?? choice ?? systemTheme();

interface ThemeState {
  /** The theme in effect (see resolveTheme). */
  theme: Theme;
  /** What the toggle last picked, or null to follow the system setting. */
  choice: Theme | null;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
  /** Swap red/green-dependent colors for ones that stay apart with color vision deficiency. */
  colorblind: boolean;
  toggleColorblind: () => void;
}

type SavedTheme = Pick<ThemeState, 'choice' | 'colorblind'>;

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

/**
 * Reads what `tm-theme` holds, in either version. Version 0 saved `theme` even for people who only
 * toggled colorblind mode, and light was its default, so only a saved dark was surely picked.
 */
const readSaved = (saved: unknown): SavedTheme => {
  if (typeof saved !== 'object' || saved === null) return { choice: null, colorblind: false };
  const choice =
    'choice' in saved ? saved.choice : 'theme' in saved && saved.theme === 'dark' ? 'dark' : null;
  return {
    choice: isTheme(choice) ? choice : null,
    colorblind: 'colorblind' in saved && saved.colorblind === true,
  };
};

/**
 * Light/dark theme and colorblind mode. The toggle's choice and colorblind mode persist to
 * localStorage under `tm-theme`; with no choice saved, the theme follows the system setting. The
 * no-FOUC script in index.html resolves the theme the same way to set the `dark` class and
 * `data-colorblind` before first paint; this store is the source of truth after that (see
 * useApplyTheme).
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: resolveTheme(null),
      choice: null,
      setTheme: (theme) => set({ choice: theme, theme: resolveTheme(theme) }),
      toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
      colorblind: false,
      toggleColorblind: () => set({ colorblind: !get().colorblind }),
    }),
    {
      name: 'tm-theme',
      version: 1,
      partialize: ({ choice, colorblind }): SavedTheme => ({ choice, colorblind }),
      migrate: readSaved,
      merge: (saved, current) => {
        const { choice, colorblind } = readSaved(saved);
        return { ...current, choice, colorblind, theme: resolveTheme(choice) };
      },
    }
  )
);

/**
 * Re-resolves the theme when the system setting changes, which only shows while no choice is
 * saved. Returns the cleanup, so it can be a useEffect callback.
 */
export const followSystemTheme = (): (() => void) => {
  const query = typeof window === 'undefined' ? undefined : window.matchMedia?.(DARK_QUERY);
  if (!query) return () => {};
  const onChange = () => useThemeStore.setState((state) => ({ theme: resolveTheme(state.choice) }));
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
