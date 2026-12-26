import { useCallback, useState } from 'react';
import { getBusRouteDisplayName } from '../../common/constants/lines';
import { useOption } from '../../common/hooks/useChartToggle';
import { getBusSpeedMapRouteHref, usePageRoute, useSetQueryParam } from '../../common/utils/router';
import {
  ALL_ROUTES,
  COLOR_BY_OPTIONS,
  DAY_TYPES,
  DEFAULT_COLOR_BY,
  DEFAULT_DAY_TYPE,
  DEFAULT_DIRECTION,
  DEFAULT_LEADERBOARD_METRIC,
  DEFAULT_LEADERBOARD_VIEW_MODE,
  DEFAULT_PERIOD,
  DEFAULT_SPEED_MEASURE,
  DEFAULT_TIME_BAND,
  DIRECTIONS,
  LEADERBOARD_METRICS,
  LEADERBOARD_VIEW_MODES,
  PERIODS,
  SPEED_MEASURES,
  TIME_BANDS,
} from './constants';
import type {
  DayType,
  DirectionFilter,
  LeaderboardMetric,
  LeaderboardViewMode,
  Period,
  SegmentColorBy,
  SpeedMeasure,
  TimeBand,
} from './types';
import { directionAndDaysLabel, offersSpeedChoice, periodLabel } from './utils';
import {
  SUBWAY_DEFAULT_PERIOD,
  SUBWAY_DEFAULT_TIME_BAND,
  SUBWAY_PERIODS,
} from '../subwayspeedmap/constants';

// The speed map's and Rankings' filters. The header renders their controls and the pages read
// them, so each is a hook over its URL param, like common/hooks/usePageFilters.ts.

const options = <K extends string>(list: { key: K; label: string }[]): [K, string][] =>
  list.map(({ key, label }) => [key, label]);

const PERIOD_OPTIONS = options(PERIODS);
const SUBWAY_PERIOD_OPTIONS = options(SUBWAY_PERIODS);
const DAY_TYPE_OPTIONS = options(DAY_TYPES);
const DIRECTION_OPTIONS = options(DIRECTIONS);
const METRIC_OPTIONS = options(LEADERBOARD_METRICS);
const VIEW_MODE_OPTIONS = options(LEADERBOARD_VIEW_MODES);
const SPEED_MEASURE_OPTIONS = options(SPEED_MEASURES);
const COLOR_BY_OPTION_LIST = options(COLOR_BY_OPTIONS);
const TIME_BAND_OPTIONS: [TimeBand, string][] = TIME_BANDS.map(({ key, label, hours }) => [
  key,
  key === 'all_day' ? label : `${label} · ${hours}`,
]);

/** Whether the speed map on screen is the subway's, which shares these filters with the bus map. */
const useIsSubway = () => {
  const { line } = usePageRoute();
  return line !== undefined && line !== 'line-bus';
};

export const usePeriod = () => {
  const isSubway = useIsSubway();
  return useOption<Period>(
    isSubway ? SUBWAY_DEFAULT_PERIOD : DEFAULT_PERIOD,
    isSubway ? SUBWAY_PERIOD_OPTIONS : PERIOD_OPTIONS,
    'period'
  );
};

export const useDayType = () => useOption<DayType>(DEFAULT_DAY_TYPE, DAY_TYPE_OPTIONS, 'dayType');

export const useTimeBand = () =>
  useOption<TimeBand>(
    useIsSubway() ? SUBWAY_DEFAULT_TIME_BAND : DEFAULT_TIME_BAND,
    TIME_BAND_OPTIONS,
    'band'
  );

export const useDirection = () =>
  useOption<DirectionFilter>(DEFAULT_DIRECTION, DIRECTION_OPTIONS, 'direction');

/** The speed the map draws, where the archive has both (see SPEED_MEASURES). */
export const useSpeedMeasure = () =>
  useOption<SpeedMeasure>(DEFAULT_SPEED_MEASURE, SPEED_MEASURE_OPTIONS, 'speed');

/**
 * The speed the map draws off `pmtilesUrl`, and the choice between the two, where it carries both.
 * The map reads which it carries off the archive's metadata and hands them back through
 * `onArchiveFields`. Until then, and for good where it has only one, `measure` is unset: each
 * segment is read by the speed the archive has (see segmentSpeedMeasure).
 */
export const useSpeedMeasureChoice = (pmtilesUrl: string | undefined) => {
  const speedMeasure = useSpeedMeasure();
  const [archiveFields, setArchiveFields] = useState<{ url: string; fields: string[] }>();
  const onArchiveFields = useCallback(
    (url: string, fields: string[]) => setArchiveFields({ url, fields }),
    []
  );
  const hasChoice =
    archiveFields !== undefined &&
    archiveFields.url === pmtilesUrl &&
    offersSpeedChoice(archiveFields.fields);
  const measure: SpeedMeasure | undefined = hasChoice ? speedMeasure.value : undefined;
  return { measure, choice: hasChoice ? speedMeasure : undefined, onArchiveFields };
};

/** What the speed map colors segments by, where the archive has free-flow times for delay. */
export const useColorBy = () =>
  useOption<SegmentColorBy>(DEFAULT_COLOR_BY, COLOR_BY_OPTION_LIST, 'colorBy');

/** The speed map's direction and days in words, as "Outbound · Weekdays" (see directionAndDaysLabel). */
export const useDirectionAndDays = () => {
  const {
    query: { date },
  } = usePageRoute();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: direction } = useDirection();
  return directionAndDaysLabel(date, period, dayType, direction);
};

/** One route of a combined route like SL4/SL5, or all of them. */
export const useRouteId = (routeIds: string[]) =>
  useOption<string>(
    ALL_ROUTES,
    [
      [ALL_ROUTES, 'All'],
      ...routeIds.map((id): [string, string] => [id, getBusRouteDisplayName(id)]),
    ],
    'routeId'
  );

/** Rankings' Rank by and By route/By segment choices, and the view they leave showing. */
export const useRankings = () => {
  const rankBy = useOption<LeaderboardMetric>(DEFAULT_LEADERBOARD_METRIC, METRIC_OPTIONS, 'rank');
  const view = useOption<LeaderboardViewMode>(
    DEFAULT_LEADERBOARD_VIEW_MODE,
    VIEW_MODE_OPTIONS,
    'rankView'
  );
  const metric =
    LEADERBOARD_METRICS.find((option) => option.key === rankBy.value) ?? LEADERBOARD_METRICS[0];
  // Segments only have a speed, so the other metrics are by route alone. The choice is kept
  // rather than reset, so going back to Speed returns to the view that was showing.
  const hasSegmentView = metric.key === 'speed';
  const viewMode: LeaderboardViewMode = hasSegmentView ? view.value : 'route';
  return { rankBy, view, metric, hasSegmentView, viewMode };
};

/** Rankings' "Frequent bus routes only" toggle, kept in the URL so links and embeds carry it. */
export const useFrequentRoutesOnly = () => {
  const { query } = usePageRoute();
  const setQueryParam = useSetQueryParam();
  const enabled = query.frequent === '1';
  const setEnabled = useCallback(
    (next: boolean) => setQueryParam('frequent', next ? '1' : undefined),
    [setQueryParam]
  );
  return { enabled, setEnabled };
};

/** The route Rankings' segment list is narrowed to, or undefined for every route. */
export const useSegmentRoute = () => {
  const { query } = usePageRoute();
  const setQueryParam = useSetQueryParam();
  const setValue = useCallback(
    (next: string | undefined) => setQueryParam('segRoute', next),
    [setQueryParam]
  );
  return { value: query.segRoute, setValue };
};

/**
 * The period on screen. A Rankings metric that ranks whole months shows the month the date is
 * in, keeping the chosen period for when another metric is picked.
 */
export const useShownPeriod = () => {
  const { page } = usePageRoute();
  const period = usePeriod();
  const { metric } = useRankings();
  const lockedToMonth = page === 'leaderboard' && Boolean(metric.monthlyOnly);
  const shown: Period = lockedToMonth ? 'monthly' : period.value;
  return { ...period, shown, lockedToMonth };
};

/** The period on screen in words, for places that show it without the date control. */
export const usePeriodDateLabel = () => {
  const {
    query: { date },
  } = usePageRoute();
  const { shown } = useShownPeriod();
  return periodLabel(date, shown);
};

/** Links a Rankings route to its speed map, showing the period Rankings shows. */
export const useSpeedMapRouteHref = () => {
  const route = usePageRoute();
  const { shown } = useShownPeriod();
  const period = shown === DEFAULT_PERIOD ? undefined : shown;
  return (busRoute: string) => getBusSpeedMapRouteHref(busRoute, route, period);
};
