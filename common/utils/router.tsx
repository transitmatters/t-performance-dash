import {
  rootRouteId,
  useLocation,
  useMatches,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { useCallback } from 'react';
import { isEqual, pickBy, startCase, toLower } from '@lodash-utils';
import type { Line, LineColorKey, LinePath, LineShort } from '../types/lines';
import { COMMUTER_RAIL_ROUTES, FERRY_ROUTES, RAIL_LINES } from '../types/lines';
import type { QueryParams, Route, Tab } from '../types/router';
import { CHART_PARAMS, DATE_PARAMS } from '../types/router';
import type { PageMetadata, Page } from '../constants/pages';
import { SYSTEM_PAGES_MAP, SUB_PAGES_MAP, ALL_PAGES } from '../constants/pages';
import { LINE_OBJECTS, getBusRouteDataIds } from '../constants/lines';
import { getBusRoutes } from '../constants/stations';
import {
  saveDateStoreSection,
  getDateStoreSection,
  getTripHopDates,
  TRIP_SECTIONS,
} from '../state/utils/dateStoreUtils';
import type { StationStore } from '../state/stationStore';
import { useStationStore } from '../state/stationStore';
import { useDateStore } from '../state/dateStore';
import type { DateStore, TripPage } from '../state/dateStore';
import { getLineColorKey, LINE_COLORS } from '../constants/colors';
import type { SearchObject } from './searchParams';
import { validateAnySearch } from './searchSchemas';
import { hasKey } from './hasKey';

export const linePathToKeyMap: Record<LinePath, Line> = {
  red: 'line-red',
  orange: 'line-orange',
  green: 'line-green',
  blue: 'line-blue',
  mattapan: 'line-mattapan',
  bus: 'line-bus',
  'commuter-rail': 'line-commuter-rail',
  ferry: 'line-ferry',
  'the-ride': 'line-RIDE',
};

const getPage = (pathItems: string[], tab: Tab): string => {
  if (tab === 'System') {
    const pageArray = pathItems.slice(1);
    if (pageArray[0] === 'rapidtransit' || pageArray[0] === 'slowzones') return 'v3Redirect';
    // Only `/` and `/system/` are Home; other top-level pages, like `/opensource/`, aren't dashboard pages.
    if (pageArray[0] === '' || (pageArray[0] === 'system' && pageArray[1] === '')) return 'landing';
    return SYSTEM_PAGES_MAP['system'][pageArray[1]];
  }
  const pageArray = pathItems.slice(2);
  if (pageArray[0] === '') return 'overview';
  if (pageArray[1]) {
    return SUB_PAGES_MAP[pageArray[0]]?.[pageArray[1]];
  }
  return pageArray[0];
};

const getTab = (path: string): Tab => {
  if (RAIL_LINES.includes(path)) {
    return 'Subway';
  } else if (path === 'bus') {
    return 'Bus';
  } else if (path === 'commuter-rail') {
    return 'Commuter Rail';
  } else if (path === 'the-ride') {
    return 'The RIDE';
  } else if (path === 'ferry') {
    return 'Ferry';
  } else {
    return 'System';
  }
};

/** True on a 404: a route rejected its params, or nothing matched the path (`_notFound`). */
export const useIsNotFound = () =>
  useMatches({
    select: (matches) =>
      matches.some((match) => match.status === 'notFound' || match._notFound === true),
  });

/** True on an embed route (`staticData.embed`), which shows a chart on someone else's page. */
export const useIsEmbed = () =>
  useMatches({ select: (matches) => matches[matches.length - 1]?.staticData?.embed === true });

/** The line, tab and page a pathname points at. Pure, so the router can use it before render. */
export const parseRoutePath = (pathname: string) => {
  // Page detection expects trailing-slash paths; a hand-typed `/red/speed` still has to work.
  const pathItems = (pathname.endsWith('/') ? pathname : `${pathname}/`).split('/');
  const linePath = pathItems[1];
  const tab = getTab(linePath ?? 'System');
  return {
    pathItems,
    tab,
    // TODO: Page doesn't cover every page name a URL can hold ('v3Redirect', or anything on a 404),
    // and neither do Route's linePath and lineShort (see routeWithQuery). Typing them as possibly
    // unknown means handling that wherever a route is read.
    // oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- see above
    page: getPage(pathItems, tab) as Page,
    line:
      linePath !== undefined && hasKey(linePathToKeyMap, linePath)
        ? linePathToKeyMap[linePath]
        : undefined,
  };
};

/**
 * An embed's path is its dashboard page's path under `/embed`, so its charts read the same line and
 * page. A page with several charts adds the chart's name: `/embed/red/service/delivered/` is a
 * chart on `/red/service/`.
 */
const withoutEmbedPrefix = (pathname: string) => {
  if (!pathname.startsWith('/embed/')) return pathname;
  const segments = pathname.slice('/embed/'.length).split('/').filter(Boolean);
  return `/${(segments.length > 2 ? segments.slice(0, -1) : segments).join('/')}/`;
};

/** Query keys that pick a route within a mode. Each one only means something on its own mode. */
export const ROUTE_PARAMS = ['busRoute', 'crRoute', 'ferryRoute'];

const ROUTE_PARAM_FOR_LINE: Partial<Record<Line, 'busRoute' | 'crRoute' | 'ferryRoute'>> = {
  'line-bus': 'busRoute',
  'line-commuter-rail': 'crRoute',
  'line-ferry': 'ferryRoute',
};

/** The line and route a from/to pair belongs to. Stop ids only mean something within one. */
export const stationScope = (line: Line | undefined, query: QueryParams) => {
  const routeParam = line ? ROUTE_PARAM_FOR_LINE[line] : undefined;
  return `${line ?? ''}:${routeParam ? (query[routeParam] ?? '') : ''}`;
};

/** The search without route params from another mode, e.g. `busRoute` on `/orange/`. */
export const stripForeignRouteParams = (pathname: string, search: SearchObject): SearchObject => {
  const { line } = parseRoutePath(withoutEmbedPrefix(pathname));
  const ownParam = line ? ROUTE_PARAM_FOR_LINE[line] : undefined;
  return pickBy(search, (_, key) => !ROUTE_PARAMS.includes(key) || key === ownParam);
};

/** The route a mode's pages open on when the URL doesn't name one. */
export const DEFAULT_ROUTE_FOR_LINE: Partial<Record<Line, string>> = {
  'line-bus': '1',
  'line-commuter-rail': 'CR-Fairmount',
  'line-ferry': 'Boat-F6',
};

/** Every route each mode's pages can show, so an unknown one is a typo or a dead link. */
const KNOWN_ROUTES_FOR_LINE: Partial<Record<Line, readonly string[]>> = {
  'line-bus': getBusRoutes(),
  'line-commuter-rail': COMMUTER_RAIL_ROUTES,
  'line-ferry': FERRY_ROUTES,
};

/** Pages that take routes beyond the station files: the bus speed map reads its tileset's. */
const ANY_ROUTE_PAGES: Page[] = ['speedmap'];

/** A raw GTFS bus route_id the API accepts, e.g. '34E' or '741' (SL1); see chalicelib/delays.py. */
const BUS_ROUTE_ID = /^\d{1,3}[A-Z]?$/;

/**
 * Whether `line`'s pages can show `route`. Bus pages fetch by route_id, so they also show routes
 * with no station file, like 34E linked from the speed map.
 */
const isKnownRoute = (line: Line, page: Page, route: string) => {
  if (ANY_ROUTE_PAGES.includes(page)) return true;
  if (line === 'line-bus' && getBusRouteDataIds(route).every((id) => BUS_ROUTE_ID.test(id))) {
    return true;
  }
  const knownRoutes = KNOWN_ROUTES_FOR_LINE[line];
  return !knownRoutes || knownRoutes.includes(route);
};

/**
 * The search with the mode's default route filled in, e.g. `/bus/ridership/` with no `busRoute`,
 * or `/bus/` with a `busRoute` that doesn't exist.
 * Pages that rank every route at once, like the leaderboard, are left without one.
 */
export const withDefaultRouteParam = (pathname: string, search: SearchObject): SearchObject => {
  const path = withoutEmbedPrefix(pathname);
  const parsed = parseRoutePath(path);
  const { line } = parsed;
  // Embed paths carry a chart name after the page, like `/embed/bus/speedmap/map/`, so read the
  // page without it: the speed map's embeds take the same routes the speed map does.
  const page: Page | undefined =
    parsed.page ??
    (path === pathname ? undefined : parseRoutePath(path.replace(/[^/]+\/?$/, '')).page);
  const param = line ? ROUTE_PARAM_FOR_LINE[line] : undefined;
  if (!line || !param || ALL_PAGES[page]?.hasRouteSelector === false) return search;
  const route = search[param];
  if (route && isKnownRoute(line, page, String(route))) return search;
  return { ...search, [param]: DEFAULT_ROUTE_FOR_LINE[line] };
};

// Merged like TanStack merges a route's validated search, so unknown params still carry over.
export const routeFromLocation = (pathname: string, search: SearchObject): Route =>
  routeWithQuery(pathname, { ...search, ...validateAnySearch(search) });

const NO_SEARCH: SearchObject = {};

/**
 * The path and search of the page on screen. useLocation moves to the next URL as soon as a
 * navigation starts, while the page being left is still rendered. The last match, not the nearest,
 * so chrome outside the page's Outlet reads the page too.
 */
export const useRenderedLocation = () => {
  const location = useLocation();
  // When no route matched the path, only the root's `/` is left, which reads as the landing page.
  const unmatched = useMatches({
    select: (matches) =>
      matches[matches.length - 1]?.routeId === rootRouteId &&
      matches.some((match) => match.status === 'notFound' || match._notFound === true),
  });
  const pathname = useMatches({
    select: (matches) => matches[matches.length - 1]?.pathname ?? '/',
  });
  const search = useMatches({
    select: (matches) => matches[matches.length - 1]?.search ?? NO_SEARCH,
  });
  return unmatched
    ? { pathname: location.pathname, search: location.search }
    : { pathname, search };
};

/** The page on screen, for chrome that renders on every kind of page. Pages use usePageParams. */
export const usePageRoute = (): Route => {
  const { pathname, search } = useRenderedLocation();
  return routeFromLocation(pathname, search);
};

const routeWithQuery = (pathname: string, query: QueryParams): Route => {
  const { pathItems, tab, page, line } = parseRoutePath(withoutEmbedPrefix(pathname));
  const colorKey = getLineColorKey(line, query.busRoute);

  return {
    line,
    // Unchecked URL segments; see parseRoutePath.
    // oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- see above
    linePath: pathItems[1] as LinePath,
    // oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- see above
    lineShort: startCase(toLower(pathItems[1]).replace('-', ' ')) as LineShort,
    page: page,
    tab,
    query,
    colorKey,
    color: LINE_COLORS[colorKey ?? 'default'],
  };
};

/**
 * The color to draw `line` in on the current page. That's the page's own color when `line` is the
 * page's line, so the bus line turns silver on a Silver Line route, and `line` itself otherwise.
 */
export const useLineColorKey = (line: Line | null | undefined): LineColorKey | undefined => {
  const route = usePageRoute();
  if (!line) return undefined;
  return line === route.line ? route.colorKey : line;
};

/**
 * Rewrite the query string in place. Query-only updates (a date or station change) keep the
 * scroll position; the page itself isn't changing. Skips a no-op, since navigating to the current
 * URL still reloads the route.
 */
export const useNavigateToQuery = () => {
  const router = useRouter();
  const navigate = useNavigate();

  return useCallback(
    (update: (search: QueryParams) => QueryParams, replace = true) => {
      // The latest location, not a render's, so back-to-back updates build on each other.
      const { search } = router.latestLocation;
      const next = pickBy(update(search), (value) => value !== undefined);
      if (isEqual(next, search)) return;
      void navigate({ to: './', search: next, replace, resetScroll: false });
    },
    [router, navigate]
  );
};

export const useUpdateQuery = () => {
  const navigateToQuery = useNavigateToQuery();

  return useCallback(
    (newQueryParams: QueryParams, replace = true) => {
      if (!newQueryParams) return;
      const { startDate, endDate, to, from, date } = newQueryParams;
      const newTempQuery: QueryParams = {};

      // A single date and a range never coexist in the URL: writing one clears the other.
      if (date) {
        newTempQuery.date = date;
        newTempQuery.startDate = undefined;
        newTempQuery.endDate = undefined;
      } else if (startDate || endDate) {
        if (startDate) newTempQuery.startDate = startDate;
        if (endDate) newTempQuery.endDate = endDate;
        newTempQuery.date = undefined;
      }

      if (to) newTempQuery.to = to;
      if (from) newTempQuery.from = from;

      navigateToQuery((search) => ({ ...search, ...newTempQuery }), replace);
    },
    [navigateToQuery]
  );
};

/**
 * Write one query param without disturbing the rest of the URL. Passing `undefined` removes the key,
 * which is how a control at its default value keeps itself out of the query string.
 */
export const useSetQueryParam = () => {
  const navigateToQuery = useNavigateToQuery();

  return useCallback(
    (key: keyof QueryParams, value: string | undefined) =>
      navigateToQuery((search) => ({ ...search, [key]: value })),
    [navigateToQuery]
  );
};

/** The query as URL params, without the given keys; leaves `query` itself alone. */
const queryWithout = (query: QueryParams, keys: string[]) =>
  new URLSearchParams(
    Object.entries(query).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && !keys.includes(entry[0])
    )
  );

export const getLineSelectionItemHref = (newLine: Line, route: Route): string => {
  const { page, line, query } = route;
  const { path, key } = LINE_OBJECTS[newLine];
  const currentPage = ALL_PAGES[page];
  if (!currentPage) return `/${path}`;
  const currentPath = currentPage.path;
  let href = `/${path}`;
  // Go to homepage if current line is selected or the selected page is not valid for the given line.
  const validPage = currentPage.lines.includes(newLine);
  if (key === line || !validPage) {
    return href;
  }
  // Drop stations and route params, which belong to the old line.
  const queryParams = queryWithout(query, ['from', 'to', ...ROUTE_PARAMS]);
  href += currentPath ? currentPath : '';
  const queryString = queryParams.toString();
  href += queryString ? `?${queryString}` : '';
  return href;
};

export const getBusRouteSelectionItemHref = (newRoute: string, route: Route): string => {
  const { query, page } = route;
  const currentPage = ALL_PAGES[page] ?? ALL_PAGES['singleTrips'];
  const currentPath = currentPage.path;
  // A page without a route selector (Rankings) has no per-route view to switch to.
  const validPage =
    currentPage.lines.includes('line-bus') && currentPage.hasRouteSelector !== false;
  if (newRoute === route.query.busRoute || !validPage) {
    return `/bus/trips/single?busRoute=${newRoute}`;
  }
  // routeId picks one route of a combined route like SL4/SL5, so it means nothing on another.
  const queryParams = queryWithout(query, ['from', 'to', 'busRoute', 'routeId']);
  queryParams.append('busRoute', newRoute);
  let href = `/bus${currentPath}`;
  href += `?${queryParams.toString() ?? ''}`;
  return href;
};

/**
 * Unlike getBusRouteSelectionItemHref, this deliberately navigates rather than reparameterizing
 * the current page -- the leaderboard's "by route" view has no filtered view of its own to land
 * on, only the speed map does (via the same `busRoute` param, resolved there against the loaded
 * tileset's route_ids -- see BusSpeedMapDetails). `period` is left off for the default, which
 * both pages share.
 */
export const getBusSpeedMapRouteHref = (
  newRoute: string,
  route: Route,
  period: string | undefined
): string => {
  const { query } = route;
  const queryParams = queryWithout(query, [
    'from',
    'to',
    'busRoute',
    'period',
    'rank',
    'rankView',
    'frequent',
    'segRoute',
    'top',
    'theme',
  ]);
  queryParams.append('busRoute', newRoute);
  if (period) queryParams.append('period', period);
  return `/bus/speedmap?${queryParams.toString()}`;
};

export const getCommuterRailRouteSelectionItemHref = (newRoute: string, route: Route): string => {
  const { query, page } = route;
  const currentPage = ALL_PAGES[page] ?? ALL_PAGES['singleTrips'];
  const currentPath = currentPage.path;
  const validPage = currentPage.lines.includes('line-commuter-rail');
  if (newRoute === route.query.crRoute || !validPage) {
    return `/commuter-rail/trips/single?crRoute=${newRoute}`;
  }
  const queryParams = queryWithout(query, ['from', 'to', 'crRoute']);
  queryParams.append('crRoute', newRoute);
  let href = `/commuter-rail${currentPath}`;
  href += `?${queryParams.toString() ?? ''}`;
  return href;
};

export const getFerryRouteSelectionItemHref = (newRoute: string, route: Route): string => {
  const { query, page } = route;
  const currentPage = ALL_PAGES[page] ?? ALL_PAGES['singleTrips'];
  const currentPath = currentPage.path;
  const validPage = currentPage.lines.includes('line-ferry');
  if (newRoute === route.query.ferryRoute || !validPage) {
    return `/ferry/trips/single?ferryRoute=${newRoute}`;
  }
  const queryParams = queryWithout(query, ['from', 'to', 'ferryRoute']);
  queryParams.append('ferryRoute', newRoute);
  let href = `/ferry${currentPath}`;
  href += `?${queryParams.toString() ?? ''}`;
  return href;
};

export const useGenerateHref = () => {
  const dateStore = useDateStore();
  const stationStore = useStationStore();

  const generateHref = useCallback(
    (newPage: PageMetadata, currentPageName: string, query: QueryParams, linePath: LinePath) => {
      const currentPage = hasKey(ALL_PAGES, currentPageName)
        ? ALL_PAGES[currentPageName]
        : undefined;
      const newQuery = getQueryParams(
        currentPage,
        newPage,
        query,
        dateStore,
        stationStore,
        linePathToKeyMap[linePath]
      );
      const newPathName = getPathName(newPage, linePath);
      return {
        pathname: newPathName,
        query: newQuery,
      };
    },
    [dateStore, stationStore]
  );
  return generateHref;
};

// TODO: We should probably use this anywhere we have links to consolidate the logic. i.e. components like <LineSelection>
export const useHandleConfigStore = () => {
  const { page, query, line } = usePageRoute();
  const currentPage = ALL_PAGES[page];
  const dateStore = useDateStore();
  const stationStore = useStationStore();

  const handlePageConfig = useCallback(
    (newPage: PageMetadata) => {
      if (currentPage)
        savePageConfigIfNecessary(currentPage, newPage, query, dateStore, stationStore, line);
    },
    [query, currentPage, dateStore, stationStore, line]
  );
  return handlePageConfig;
};

const getDateQueryParams = (
  currentPage: PageMetadata | undefined,
  newPage: PageMetadata,
  query: QueryParams,
  dateStore: DateStore
) => {
  if (!currentPage) {
    return getDateStoreSection(newPage.dateStoreSection, dateStore);
  }
  if (currentPage.dateStoreSection === newPage.dateStoreSection) {
    return Object.fromEntries(Object.entries(query).filter(([key]) => DATE_PARAMS.includes(key)));
  }
  // Between the two trip views, what is on screen beats what is in the store.
  const hopDates = getTripHopDates(currentPage.dateStoreSection, newPage.dateStoreSection, query);
  if (hopDates) return hopDates;
  return getDateStoreSection(newPage.dateStoreSection, dateStore);
};

/**
 * Chart view state survives the single/multi hop — the two views share these controls, and a day
 * filter means the same thing on both. It is dropped anywhere else, so it can't follow the user
 * onto pages that never asked for it.
 */
const getChartQueryParams = (
  currentPage: PageMetadata | undefined,
  newPage: PageMetadata,
  query: QueryParams
) => {
  if (!currentPage) return undefined;
  if (
    !TRIP_SECTIONS.includes(currentPage.dateStoreSection) ||
    !TRIP_SECTIONS.includes(newPage.dateStoreSection)
  ) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(query).filter(([key, value]) => CHART_PARAMS.includes(key) && value)
  );
};

const getBusRouteQueryParam = (newPage: PageMetadata, query: QueryParams) => {
  if (newPage.hasRouteSelector === false) return undefined;
  if (query.busRoute) return { busRoute: query.busRoute };
  if (newPage.defaultBusRoute) return { busRoute: newPage.defaultBusRoute };
  return undefined;
};

const getCRRouteQueryParam = (newPage: PageMetadata, query: QueryParams) => {
  if (newPage.hasRouteSelector === false) return undefined;
  if (query.crRoute) return { crRoute: query.crRoute };
  return undefined;
};

const getFerryRouteQueryParam = (newPage: PageMetadata, query: QueryParams) => {
  if (newPage.hasRouteSelector === false) return undefined;
  if (query.ferryRoute) return { ferryRoute: query.ferryRoute };
  return undefined;
};

/** Remembered stations are only reused on the line and route they were picked on. */
const getStationQueryParams = (
  currentPage: PageMetadata | undefined,
  newPage: PageMetadata,
  query: QueryParams,
  stationStore: StationStore,
  newScope: string
) => {
  if (!newPage.hasStationStore) return null;
  if (currentPage && currentPage.hasStationStore && query.from && query.to)
    return { from: query.from, to: query.to };
  if (stationStore.from && stationStore.to && stationStore.scope === newScope)
    return { from: stationStore.from, to: stationStore.to };
  return undefined;
};

export const getQueryParams = (
  currentPage: PageMetadata | undefined,
  newPage: PageMetadata,
  query: QueryParams,
  dateStore: DateStore,
  stationStore: StationStore,
  newLine: Line | undefined
) => {
  const routeParams = {
    ...getBusRouteQueryParam(newPage, query),
    ...getCRRouteQueryParam(newPage, query),
    ...getFerryRouteQueryParam(newPage, query),
  };
  const newScope = stationScope(newLine, routeParams);
  return {
    ...getStationQueryParams(currentPage, newPage, query, stationStore, newScope),
    ...getDateQueryParams(currentPage, newPage, query, dateStore),
    ...getChartQueryParams(currentPage, newPage, query),
    ...routeParams,
  };
};

/**
 * The speed map and Rankings share the single-day trips date section without being trip views, so
 * the section alone can't say whether a page is one.
 */
const isTripPage = (page: string): page is TripPage =>
  page === 'singleTrips' || page === 'multiTrips';

/**
 * Where the sidebar's Trips item goes: the trip view already open, or else the one last used, so a
 * picked date range is still there on the way back.
 */
export const getNavTripPage = (currentPage: string, tripPage: TripPage): PageMetadata =>
  isTripPage(currentPage) ? ALL_PAGES[currentPage] : ALL_PAGES[tripPage];

const getPathName = (newPage: PageMetadata, linePath: LinePath) => {
  return `/${newPage.dateStoreSection === 'system' ? 'system' : linePath}${newPage.path}`;
};

export const savePageConfigIfNecessary = (
  currentPage: PageMetadata,
  newPage: PageMetadata,
  query: QueryParams,
  dateStore: DateStore,
  stationStore: StationStore,
  line: Line | undefined
) => {
  if (!(currentPage.dateStoreSection === newPage.dateStoreSection)) {
    saveDateStoreSection(currentPage.dateStoreSection, query, dateStore);
  }
  if (isTripPage(currentPage.key) && !isTripPage(newPage.key)) {
    dateStore.setTripPage(currentPage.key);
  }
  if (!(currentPage.hasStationStore === newPage.hasStationStore)) {
    stationStore.setStationStore({
      from: query.from,
      to: query.to,
      scope: stationScope(line, query),
    });
  }
};
