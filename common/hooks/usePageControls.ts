import type { DateStoreSection } from '../constants/pages';
import { ALL_PAGES } from '../constants/pages';
import type { Line } from '../types/lines';
import { usePageRoute } from '../utils/router';
import { otherShutdownLines } from '../../modules/shutdowns';
import { isSlowZonesLine } from '../../modules/slowzones/types';

/** The modes whose pages are per route, so they get a route picker. */
const ROUTED_LINES: Line[] = ['line-bus', 'line-commuter-rail', 'line-ferry'];

const SECTIONS_WITH_CONTROLS: DateStoreSection[] = [
  'singleTrips',
  'multiTrips',
  'line',
  'overview',
  'system',
];

/** Which header controls the current page gets. The desktop header and mobile sheet share it. */
export const usePageControls = () => {
  const {
    line,
    lineShort,
    colorKey,
    page,
    tab,
    query: { busRoute, crRoute, ferryRoute },
  } = usePageRoute();
  const config = page ? ALL_PAGES[page] : undefined;
  const section = config?.dateStoreSection;
  const isTrips = section === 'singleTrips' || section === 'multiTrips';
  // Other lines' shutdowns need a subway to compare against; slow zones need a subway trip.
  const chartOverlays = (config?.chartOverlays ?? []).filter(
    (overlay) =>
      (overlay !== 'otherShutdowns' || otherShutdownLines(lineShort).length > 0) &&
      (overlay !== 'slowZones' || isSlowZonesLine(lineShort))
  );

  return {
    visible:
      section !== undefined &&
      SECTIONS_WITH_CONTROLS.includes(section) &&
      (line !== undefined || tab === 'System'),
    line,
    colorKey,
    busRoute,
    crRoute,
    ferryRoute,
    queryType: section === 'singleTrips' ? ('single' as const) : ('range' as const),
    showRouteSelector:
      config?.hasRouteSelector !== false && line !== undefined && ROUTED_LINES.includes(line),
    // Pages that only borrow the singleTrips section for date storage (like the bus speed map)
    // aren't stop-to-stop pages, so they get neither stations nor the trip-view switch.
    showTripControls: isTrips && line !== undefined && Boolean(config?.hasStationStore),
    // The Overview is fixed to the last month, so it has no date control.
    showDateControl: section !== 'overview' && (line !== undefined || section === 'system'),
    showPeriodDate: Boolean(config?.hasPeriodDate),
    /** The overlays this page's charts can draw for this line, in menu order. */
    chartOverlays,
  };
};
