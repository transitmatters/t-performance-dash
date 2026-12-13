import { useCallback } from 'react';
import type { ChartOverlay } from '../constants/pages';
import { ALL_PAGES } from '../constants/pages';
import { useDisplayStore } from '../state/displayStore';
import { usePageRoute, useSetQueryParam } from '../utils/router';
import { otherShutdownLines } from '../../modules/shutdowns/utils/shutdowns';
import { isSlowZonesLine } from '../../modules/slowzones/types';

const OVERLAYS = {
  events: {
    label: 'Major events',
    description: 'Shutdowns, diversions and other big service changes',
    saved: 'showEvents',
    save: 'setShowEvents',
  },
  otherShutdowns: {
    label: 'Shutdowns on other lines',
    description: 'Subway shuttles and suspensions that can shift riders onto this line',
    saved: 'showOtherShutdowns',
    save: 'setShowOtherShutdowns',
  },
  slowZones: {
    label: 'Slow zones',
    description: 'Time slow zones added to this trip',
    saved: 'showSlowZones',
    save: 'setShowSlowZones',
  },
  weather: {
    label: 'Weather',
    description: 'Rain, snow, fog and storms',
    saved: 'showWeather',
    save: 'setShowWeather',
  },
  temperature: {
    label: 'Temperature',
    description: 'Outdoor temperature in Boston',
    saved: 'showTemperature',
    save: 'setShowTemperature',
  },
} as const satisfies Record<
  ChartOverlay,
  { label: string; description: string; saved: string; save: string }
>;

/** The `?overlays=` value for a set of overlays. `none` keeps an empty set in the URL. */
export const overlaysParam = (on: ChartOverlay[]) => (on.length > 0 ? on.join(',') : 'none');

/** The overlays a `?overlays=` value turns on, of those offered, or undefined without one. */
export const parseOverlaysParam = (param: string | undefined, offered: ChartOverlay[]) => {
  if (param === undefined) return undefined;
  const listed = param.split(',');
  return offered.filter((overlay) => listed.includes(overlay));
};

/** The overlays the current page's charts can draw for its line, in menu order. */
export const usePageChartOverlays = (): ChartOverlay[] => {
  const { page, lineShort } = usePageRoute();
  const overlays = (page ? ALL_PAGES[page].chartOverlays : undefined) ?? [];
  // Other lines' shutdowns need a subway to compare against; slow zones need a subway trip.
  return overlays.filter(
    (overlay) =>
      (overlay !== 'otherShutdowns' || otherShutdownLines(lineShort).length > 0) &&
      (overlay !== 'slowZones' || isSlowZonesLine(lineShort))
  );
};

/**
 * The overlays this page's charts draw: the link's `?overlays=` when it has one, so a shared link
 * shows what the sender saw, or else the reader's saved settings. Only ever ones the page's Chart
 * overlays menu offers, so an overlay can't get stuck on where there's no toggle for it.
 */
export const useActiveChartOverlays = (): ChartOverlay[] => {
  const offered = usePageChartOverlays();
  const { query } = usePageRoute();
  const saved = useDisplayStore();
  return (
    parseOverlaysParam(query.overlays, offered) ??
    offered.filter((overlay) => saved[OVERLAYS[overlay].saved])
  );
};

/** Whether charts on this page should draw `overlay`. */
export const useChartOverlay = (overlay: ChartOverlay): boolean =>
  useActiveChartOverlays().includes(overlay);

/**
 * Turns an overlay on or off. Saved for the reader's next visit, and written to the URL so the
 * address bar, like Copy link, gives a link that draws the same overlays.
 */
export const useSetChartOverlay = () => {
  const offered = usePageChartOverlays();
  const active = useActiveChartOverlays();
  const setQueryParam = useSetQueryParam();
  return useCallback(
    (overlay: ChartOverlay, on: boolean) => {
      useDisplayStore.getState()[OVERLAYS[overlay].save](on);
      const next = offered.filter((key) => (key === overlay ? on : active.includes(key)));
      setQueryParam('overlays', overlaysParam(next));
    },
    [offered, active, setQueryParam]
  );
};

/** The `overlays` param a link or embed of this page needs; empty where the page draws none. */
export const useOverlaysSearch = (): { overlays?: string } => {
  const offered = usePageChartOverlays();
  const active = useActiveChartOverlays();
  return offered.length > 0 ? { overlays: overlaysParam(active) } : {};
};

/** The page's Chart overlays menu: each overlay it offers, whether it's on, and its toggle. */
export const useChartOverlayOptions = () => {
  const offered = usePageChartOverlays();
  const active = useActiveChartOverlays();
  const setOverlay = useSetChartOverlay();
  return offered.map((key) => ({
    key,
    label: OVERLAYS[key].label,
    description: OVERLAYS[key].description,
    checked: active.includes(key),
    setChecked: (checked: boolean) => setOverlay(key, checked),
  }));
};
