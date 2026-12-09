import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import {
  faMapLocationDot,
  faHouse,
  faUsers,
  faWarning,
  faClockFour,
  faGaugeHigh,
  faTableColumns,
  faStopwatch20,
  faCalendarDays,
  faCalendarXmark,
  faTrain,
  faMap,
  faRankingStar,
  faCalendarCheck,
} from '@fortawesome/free-solid-svg-icons';
import type { BusRoute, Line } from '../types/lines';

export type Page = keyof typeof PAGES;

export enum PAGES {
  landing = 'landing',
  overview = 'overview',
  speed = 'speed',
  fleet = 'fleet',
  predictions = 'predictions',
  delays = 'delays',
  service = 'service',
  slowzones = 'slowzones',
  systemSlowzones = 'systemSlowzones',
  systemServiceAndRidership = 'systemServiceAndRidership',
  ridership = 'ridership',
  reliability = 'reliability',
  singleTrips = 'singleTrips',
  multiTrips = 'multiTrips',
  // Must stay identical to the URL segment: getPage() in common/utils/router.tsx returns
  // the raw path segment for a top-level page, and ALL_PAGES is indexed by the result.
  speedmap = 'speedmap',
  leaderboard = 'leaderboard',
}

export type DateStoreSection =
  | 'landing'
  | 'line'
  | 'overview'
  | 'singleTrips'
  | 'multiTrips'
  | 'system';

/** What a page's charts can draw over their data, offered in its Chart overlays menu. */
export type ChartOverlay = 'events' | 'otherShutdowns' | 'slowZones' | 'weather' | 'temperature';

/** Line pages whose date-range charts mark major events and other lines' shutdowns. */
const LINE_CHART_OVERLAYS: ChartOverlay[] = ['events', 'otherShutdowns'];

export type PageMetadata = {
  key: string;
  path: string;
  name: string;
  lines: Line[];
  icon: IconDefinition;
  hasStationStore?: boolean;
  // Defaults to true. The leaderboard ranks across all routes at once, so it has no single
  // route to parameterize the page with.
  hasRouteSelector?: boolean;
  /** Shows a day, week or month around the selected date, picked in the header. */
  hasPeriodDate?: boolean;
  // Route to open on when navigating in without one already selected, e.g. from the
  // leaderboard, which carries no busRoute of its own.
  defaultBusRoute?: BusRoute;
  dateStoreSection: DateStoreSection;
  title?: string;
  /** Overlays this page's charts can draw. Without any, the page has no Chart overlays menu. */
  chartOverlays?: ChartOverlay[];
};

export type PageMap = {
  [key in PAGES]: PageMetadata;
};

export const ALL_PAGES: PageMap = {
  landing: {
    key: 'landing',
    path: '/',
    name: 'Home',
    lines: [],
    icon: faHouse,
    dateStoreSection: 'landing',
  },
  singleTrips: {
    key: 'singleTrips',
    path: '/trips/single',
    name: 'Trips',
    title: 'Trips',
    lines: [
      'line-red',
      'line-blue',
      'line-green',
      'line-orange',
      'line-mattapan',
      'line-commuter-rail',
      'line-bus',
      'line-ferry',
    ],
    icon: faMapLocationDot,
    hasStationStore: true,
    dateStoreSection: 'singleTrips',
    chartOverlays: ['weather', 'temperature'],
  },
  multiTrips: {
    key: 'multiTrips',
    path: '/trips/multi',
    name: 'Multi-day trips',
    title: 'Multi-day trips',
    lines: [
      'line-red',
      'line-blue',
      'line-green',
      'line-orange',
      'line-mattapan',
      'line-commuter-rail',
      'line-bus',
      'line-ferry',
    ],
    icon: faCalendarDays,
    dateStoreSection: 'multiTrips',
    hasStationStore: true,
    chartOverlays: ['events', 'otherShutdowns', 'slowZones', 'weather', 'temperature'],
  },
  overview: {
    key: 'overview',
    path: '/',
    name: 'Line overview',
    lines: [
      'line-red',
      'line-blue',
      'line-green',
      'line-orange',
      'line-mattapan',
      'line-bus',
      'line-commuter-rail',
    ],
    defaultBusRoute: '1',
    dateStoreSection: 'overview',
    icon: faTableColumns,
  },
  speed: {
    key: 'speed',
    path: '/speed',
    name: 'Speed',
    lines: ['line-red', 'line-orange', 'line-blue', 'line-green', 'line-mattapan', 'line-bus'],
    icon: faGaugeHigh,
    dateStoreSection: 'line',
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  fleet: {
    key: 'fleet',
    path: '/fleet',
    name: 'Fleet',
    // Not Blue or Mattapan: each runs a single car type with no "new" fleet, so the charts are
    // flat. Add them here and to LINE_PAGE_LINES.fleet if that changes.
    lines: ['line-red', 'line-orange', 'line-green', 'line-bus', 'line-commuter-rail'],
    icon: faTrain,
    dateStoreSection: 'line',
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  predictions: {
    key: 'predictions',
    path: '/predictions',
    name: 'Predictions',
    lines: ['line-red', 'line-orange', 'line-blue', 'line-green', 'line-mattapan'],
    icon: faStopwatch20,
    dateStoreSection: 'line',
  },
  service: {
    key: 'service',
    path: '/service',
    name: 'Service',
    lines: [
      'line-red',
      'line-orange',
      'line-blue',
      'line-green',
      'line-mattapan',
      'line-bus',
      'line-commuter-rail',
    ],
    dateStoreSection: 'line',
    icon: faClockFour,
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  delays: {
    key: 'delays',
    path: '/delays',
    name: 'Delays',
    lines: [
      'line-red',
      'line-orange',
      'line-blue',
      'line-green',
      'line-mattapan',
      'line-commuter-rail',
      'line-bus',
    ],
    icon: faCalendarXmark,
    dateStoreSection: 'line',
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  slowzones: {
    key: 'slowzones',
    path: '/slowzones',
    name: 'Slow zones',
    lines: ['line-red', 'line-blue', 'line-orange', 'line-green', 'line-mattapan'],
    icon: faWarning,
    dateStoreSection: 'line',
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  systemSlowzones: {
    key: 'systemSlowzones',
    path: '/slowzones',
    name: 'Slow zones',
    lines: [],
    icon: faWarning,
    dateStoreSection: 'system',
    chartOverlays: ['events'],
  },
  systemServiceAndRidership: {
    key: 'systemServiceAndRidership',
    path: '/ridership',
    name: 'Service & Ridership',
    lines: [],
    icon: faUsers,
    dateStoreSection: 'system',
  },
  ridership: {
    key: 'ridership',
    path: '/ridership',
    name: 'Ridership',
    lines: [
      'line-red',
      'line-blue',
      'line-green',
      'line-orange',
      'line-bus',
      'line-commuter-rail',
      'line-ferry',
      'line-RIDE',
    ],
    icon: faUsers,
    dateStoreSection: 'line',
    chartOverlays: LINE_CHART_OVERLAYS,
  },
  reliability: {
    key: 'reliability',
    path: '/reliability',
    name: 'Reliability',
    lines: [
      'line-red',
      'line-orange',
      'line-blue',
      'line-green',
      'line-mattapan',
      'line-bus',
      'line-commuter-rail',
      'line-RIDE',
    ],
    icon: faCalendarCheck,
    dateStoreSection: 'line',
  },
  speedmap: {
    key: 'speedmap',
    path: '/speedmap',
    name: 'Speed map',
    title: 'Bus speed map',
    lines: ['line-bus'],
    icon: faMap,
    // Route 1, same as the rest of the bus pages' entry points.
    defaultBusRoute: '1',
    // 'singleTrips' is the only section whose stored selection is a single date, and
    // sharing it means the chosen service date carries over to and from the trips pages.
    dateStoreSection: 'singleTrips',
    hasPeriodDate: true,
  },
  leaderboard: {
    key: 'leaderboard',
    path: '/leaderboard',
    name: 'Rankings',
    title: 'Bus rankings',
    lines: ['line-bus'],
    icon: faRankingStar,
    // Ranks across every route or segment at once, so there's no single route to
    // parameterize the page with.
    hasRouteSelector: false,
    // Single date rather than a range: the "by segment" view's day/week/month files are
    // precomputed alongside the speed map's pmtiles from the same generation step, and only
    // cover those same materialized periods, not an arbitrary range. The "by route" view
    // derives its own start/end range from this same single date + period (periodDateRange in
    // modules/busspeedmap/utils.ts) rather than getting a second, mismatched date control.
    dateStoreSection: 'singleTrips',
    hasPeriodDate: true,
  },
};

/* Groups of pages for tab sections */
export const TRIP_PAGES = [ALL_PAGES.singleTrips, ALL_PAGES.multiTrips];

/* Multi-day trips is reached from the in-page TripModeToggle, not the sidebar */
export const NAV_TRIP_PAGES = [ALL_PAGES.singleTrips];

/**
 * Every line's tabs, in one order that follows the homepage scoreboard's columns: service,
 * reliability, delays, speed, ridership. Slow zones sits by Speed, since the scoreboard's Speed
 * cell counts time lost to them. Pages only some modes have come after. Each line shows the ones
 * whose `lines` include it.
 */
export const LINE_PAGES = [
  ALL_PAGES.overview,
  ALL_PAGES.service,
  ALL_PAGES.reliability,
  ALL_PAGES.delays,
  ALL_PAGES.speed,
  ALL_PAGES.slowzones,
  ALL_PAGES.ridership,
  ALL_PAGES.fleet,
  ALL_PAGES.predictions,
  ALL_PAGES.speedmap,
  ALL_PAGES.leaderboard,
  ...NAV_TRIP_PAGES,
];

/* Bus pages that cover every route at once; the sidebar lists them apart from the route's own. */
export const BUS_SYSTEM_PAGES: PageMetadata[] = [ALL_PAGES.speedmap, ALL_PAGES.leaderboard];

export const SUB_PAGES_MAP: Record<string, Record<string, Page>> = {
  trips: {
    single: 'singleTrips',
    multi: 'multiTrips',
  },
  system: {
    slowzones: 'systemSlowzones',
    ridership: 'systemServiceAndRidership',
  },
};

export const SYSTEM_PAGES_MAP: Record<string, Record<string, Page>> = {
  system: {
    slowzones: 'systemSlowzones',
    ridership: 'systemServiceAndRidership',
  },
};
