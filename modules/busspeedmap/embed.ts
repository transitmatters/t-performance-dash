import { pickBy } from '@lodash-utils';
import { getBusRouteDisplayName, stripLegacySuffix } from '../../common/constants/lines';
import type { BusSpeedMapEmbedChart } from '../../common/constants/staticRoutes';
import type { QueryParams } from '../../common/types/router';
import { getEmbedSnippet } from '../../common/utils/embed';
import { stringifySearch } from '../../common/utils/searchParams';
import { ALL_ROUTES } from './constants';
import type { DayType, LeaderboardMetric, LeaderboardViewMode, Period, TimeBand } from './types';

const keepParams = (query: QueryParams, keys: string[]) =>
  pickBy(query, (value, key) => value !== undefined && keys.includes(key));

/** What each speed map embed keeps from the page's query. */
const SPEED_MAP_PARAMS: Record<BusSpeedMapEmbedChart, string[]> = {
  map: [
    'busRoute',
    'routeId',
    'date',
    'period',
    'dayType',
    'band',
    'direction',
    'speed',
    'colorBy',
  ],
  // The card shows every time of day, so it has no use for the band.
  delay: ['busRoute', 'routeId', 'date', 'period', 'dayType', 'direction'],
};

const SPEED_MAP_HEIGHTS: Record<BusSpeedMapEmbedChart, number> = { map: 640, delay: 520 };

/** The route on show: one of a combined route like SL4/SL5 when narrowed to it. */
const routeName = (query: QueryParams) => {
  const route =
    query.routeId && query.routeId !== ALL_ROUTES
      ? getBusRouteDisplayName(query.routeId)
      : query.busRoute && stripLegacySuffix(query.busRoute);
  return route ? `Route ${route}` : 'MBTA bus';
};

export const getBusSpeedMapEmbedTitle = (chart: BusSpeedMapEmbedChart, query: QueryParams) => {
  if (chart === 'delay') return `${routeName(query)} delay vs light-traffic time`;
  return `${routeName(query)} ${query.colorBy === 'delay' ? 'delay between stops' : 'bus speeds'}`;
};

/** The speed map the embed comes from, for its "view on the dashboard" link. */
export const getBusSpeedMapPageUrl = (chart: BusSpeedMapEmbedChart, query: QueryParams) =>
  `${window.location.origin}/bus/speedmap/${stringifySearch(keepParams(query, SPEED_MAP_PARAMS[chart]))}`;

export const getBusSpeedMapEmbedSnippet = (chart: BusSpeedMapEmbedChart, query: QueryParams) =>
  getEmbedSnippet(
    `/embed/bus/speedmap/${chart}/${stringifySearch(keepParams(query, SPEED_MAP_PARAMS[chart]))}`,
    getBusSpeedMapEmbedTitle(chart, query),
    SPEED_MAP_HEIGHTS[chart]
  );

const RANKINGS_PARAMS = [
  'date',
  'period',
  'rank',
  'rankView',
  'dayType',
  'band',
  'frequent',
  'segRoute',
];

export const DEFAULT_RANKINGS_EMBED_ROWS = 10;
/** The most rows the route view fetches; segments run deeper, but a list this long is plenty. */
const MAX_RANKINGS_EMBED_ROWS = 200;

/** The `top` param as a row count: a whole number from 1 up, or the default. */
export const parseRankingsEmbedRows = (top: string | undefined) => {
  const rows = Number(top);
  if (!Number.isInteger(rows) || rows < 1) return DEFAULT_RANKINGS_EMBED_ROWS;
  return Math.min(rows, MAX_RANKINGS_EMBED_ROWS);
};

/** Rankings' page, for the embed's "view on the dashboard" link. */
export const getRankingsPageUrl = (query: QueryParams) =>
  `${window.location.origin}/bus/leaderboard/${stringifySearch(keepParams(query, RANKINGS_PARAMS))}`;

interface RankingsEmbedList {
  date: string;
  period: Period;
  rank: LeaderboardMetric;
  viewMode: LeaderboardViewMode;
  /** Segments are ranked within a day type and time band; routes over every trip. */
  dayType: DayType;
  band: TimeBand;
  frequent: boolean;
  /** The route a segment list is narrowed to. */
  segRoute?: string;
}

/**
 * The iframe for the list on screen, with every filter written out so it keeps showing the same
 * list. So is `top`, so whoever pastes it can see how to list more or fewer rows; the height fits
 * the default count, and segment rows run taller.
 */
export const getRankingsEmbedSnippet = (list: RankingsEmbedList, title: string) => {
  const isSegment = list.viewMode === 'segment';
  const search = {
    date: list.date,
    period: list.period,
    rank: list.rank,
    rankView: isSegment ? 'segment' : undefined,
    dayType: isSegment ? list.dayType : undefined,
    band: isSegment ? list.band : undefined,
    frequent: list.frequent ? '1' : undefined,
    segRoute: isSegment ? list.segRoute : undefined,
    top: DEFAULT_RANKINGS_EMBED_ROWS,
  };
  const height = isSegment ? 200 + 74 * search.top : 160 + 37 * search.top;
  return getEmbedSnippet(`/embed/bus/leaderboard/${stringifySearch(search)}`, title, height);
};
