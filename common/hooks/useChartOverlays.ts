import type { ChartOverlay } from '../constants/pages';
import { ALL_PAGES } from '../constants/pages';
import { useDisplayStore } from '../state/displayStore';
import { usePageRoute } from '../utils/router';
import { otherShutdownLines } from '../../modules/shutdowns/utils/shutdowns';
import { isSlowZonesLine } from '../../modules/slowzones/types';

const STORE_KEYS = {
  events: 'showEvents',
  otherShutdowns: 'showOtherShutdowns',
  slowZones: 'showSlowZones',
  weather: 'showWeather',
  temperature: 'showTemperature',
} as const;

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
 * Whether charts should draw `overlay`: the reader has it on, and this page offers it in its Chart
 * overlays menu. A page without the toggle never draws the overlay, so it can't get stuck on.
 */
export const useChartOverlay = (overlay: ChartOverlay): boolean => {
  const on = useDisplayStore((state) => state[STORE_KEYS[overlay]]);
  return usePageChartOverlays().includes(overlay) && on;
};
