import Color from 'color';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { DATE_FORMAT } from '../../common/constants/dates';
import { FREQUENT_BUS_ROUTE_IDS, getBusRouteDisplayName } from '../../common/constants/lines';
import type { BusSpeedLeaderboardEntry, BusTripCounts } from '../../common/types/dataPoints';
import { getBusRouteGroup } from '../../common/utils/stations';
import { getFormattedTimeString } from '../../common/utils/time';
import type { HeadwayField } from '../reliability/utils';
import { HEADWAY_FIELDS } from '../reliability/utils';
import {
  DAY_TYPES,
  DELAY_COLOR_STOPS,
  DIRECTIONS,
  FREE_FLOW_HOURS,
  TIME_BANDS,
  MIN_RUNNING_SPEED_SEGMENT_M,
  NO_SPEED_COLOR,
  SPEED_COLOR_STOPS,
  SYSTEM_WIDE_ROUTE,
} from './constants';
import type {
  BusDwellProperties,
  BusSpeedSegmentLeaderboardEntry,
  BusSpeedSegmentLeaderboardResponse,
  BusSpeedSegmentProperties,
  DayType,
  DirectionFilter,
  LeaderboardMetricConfig,
  Period,
  SpeedMeasure,
  StopDwell,
  TimeBand,
} from './types';

dayjs.extend(isoWeek);

/**
 * The URL holds a single date (shared with the trips pages via dateStoreSection: 'singleTrips');
 * a week or month is the one containing it. Weeks are ISO weeks, Monday to Sunday, as the
 * pipeline's weekly files are.
 */
export const periodStart = (date: string, period: Period): string => {
  if (period === 'daily') return date;
  return dayjs(date)
    .startOf(period === 'monthly' ? 'month' : 'isoWeek')
    .format(DATE_FORMAT);
};

export const periodEnd = (date: string, period: Period): string => {
  if (period === 'daily') return date;
  return dayjs(date)
    .endOf(period === 'monthly' ? 'month' : 'isoWeek')
    .format(DATE_FORMAT);
};

const PERIOD_UNITS = { daily: 'day', weekly: 'week', monthly: 'month' } as const;

/** One period on or back, keeping the day of the month where it can (Jan 31 → Feb 28). */
export const stepPeriod = (date: string, period: Period, step: 1 | -1): string =>
  dayjs(date).add(step, PERIOD_UNITS[period]).format(DATE_FORMAT);

export const clampDate = (date: string, minDate: string, maxDate: string): string =>
  date < minDate ? minDate : date > maxDate ? maxDate : date;

/** Whether the next (or previous) period has any day inside the bounds. */
export const canStepPeriod = (
  date: string,
  period: Period,
  step: 1 | -1,
  minDate: string,
  maxDate: string
): boolean => {
  const target = stepPeriod(date, period, step);
  return step > 0 ? periodStart(target, period) <= maxDate : periodEnd(target, period) >= minDate;
};

/** The span a period covers, in words: "Thu, Nov 5, 2026", "Nov 2 – 8, 2026", "November 2026". */
export const periodLabel = (date: string | undefined, period: Period): string | undefined => {
  if (!date) return undefined;
  const day = dayjs(date);
  if (period === 'daily') return day.format('ddd, MMM D, YYYY');
  if (period === 'monthly') return day.format('MMMM YYYY');
  const start = day.startOf('isoWeek');
  const end = day.endOf('isoWeek');
  const endFormat = start.isSame(end, 'month') ? 'D, YYYY' : 'MMM D, YYYY';
  const startFormat = start.isSame(end, 'year') ? 'MMM D' : 'MMM D, YYYY';
  return `${start.format(startFormat)} – ${end.format(endFormat)}`;
};

/** The days on screen in words: "Weekdays", or the day itself for a single one, as "Wednesday". */
export const daysLabel = (
  date: string | undefined,
  period: Period,
  dayType: DayType
): string | undefined =>
  period === 'daily'
    ? date && dayjs(date).format('dddd')
    : DAY_TYPES.find(({ key }) => key === dayType)?.label;

/** "AM peak, 7–9 AM", or just "All day". */
export const timeBandLabel = (timeBand: TimeBand): string | undefined => {
  const band = TIME_BANDS.find(({ key }) => key === timeBand);
  return band && (band.key === 'all_day' ? band.label : `${band.label}, ${band.hours}`);
};

/**
 * The speed map's direction and days in words, as "Outbound · Weekdays". A single day is wholly
 * one day type, so it's named instead: "Outbound · Wednesday".
 */
export const directionAndDaysLabel = (
  date: string | undefined,
  period: Period,
  dayType: DayType,
  direction: DirectionFilter
): string =>
  [DIRECTIONS.find(({ key }) => key === direction)?.label, daysLabel(date, period, dayType)]
    .filter(Boolean)
    .join(' · ');

/** The current, still-accumulating week/month has a tile too, built from partial data. */
export const isPeriodInProgress = (date: string | undefined, period: Period): boolean => {
  if (!date || period === 'daily') return false;
  return dayjs(periodEnd(date, period)).endOf('day').isAfter(dayjs());
};

/**
 * The last day a partial week or month's file covers: the newest published day, which is the day
 * before yesterday until yesterday's ingest has run. That includes a period that ended yesterday,
 * whose file still stops a day short until then. Undefined once the period is fully published, and
 * while none of it is (all of the 1st of a month, or the 2nd before the 1st is out).
 */
export const inProgressThrough = (
  date: string | undefined,
  period: Period,
  latestDate: string | undefined
): string | undefined => {
  if (!date || !latestDate || period === 'daily') return undefined;
  const isPartial = periodStart(date, period) <= latestDate && latestDate < periodEnd(date, period);
  return isPartial ? latestDate : undefined;
};

/**
 * The route leaderboard's API takes an arbitrary [start_date, end_date] range; the merged
 * leaderboard page derives one from the single selected date the same way the segment
 * leaderboard's file layout already carves up service -- a calendar day, an ISO week
 * (Monday-start), or a calendar month. A still-in-progress week/month is capped at today
 * rather than requesting into the future, matching the "figures reflect service so far" note
 * shown alongside it.
 */
export const periodDateRange = (
  date: string,
  period: Period
): { start_date: string; end_date: string } => {
  const format = 'YYYY-MM-DD';
  if (period === 'daily') return { start_date: date, end_date: date };

  const day = dayjs(date);
  const start = period === 'monthly' ? day.startOf('month') : day.startOf('isoWeek');
  const naturalEnd = period === 'monthly' ? day.endOf('month') : day.endOf('isoWeek');
  const today = dayjs();
  const end = naturalEnd.isAfter(today) ? today : naturalEnd;
  return { start_date: start.format(format), end_date: end.format(format) };
};

type ByBand<T> = Partial<Record<TimeBand, T>>;
type ByDayType<T> = Partial<Record<DayType, ByBand<T>>>;

/** Whether a daily or weekly/monthly file is keyed straight by time_band, as a daily one is. */
export const isKeyedByBand = <T>(data: ByBand<T> | ByDayType<T>): data is ByBand<T> =>
  Object.keys(data).every((key) => TIME_BANDS.some((band) => band.key === key));

/** Whether a daily or weekly/monthly file is keyed by day_type first, as a weekly/monthly one is. */
export const isKeyedByDayType = <T>(data: ByBand<T> | ByDayType<T>): data is ByDayType<T> =>
  Object.keys(data).every((key) => DAY_TYPES.some((dayType) => dayType.key === key));

/**
 * Daily files are keyed straight by time_band; weekly/monthly nest one level deeper by
 * day_type first. Normalizing that shape difference here means the leaderboard UI can always
 * ask for "this band" without branching on period itself -- a missing key (an empty band, or
 * a still-in-progress period missing a day_type entirely) just reads back as an empty list.
 */
export const selectSegmentLeaderboardEntries = (
  data: BusSpeedSegmentLeaderboardResponse,
  period: Period,
  dayType: DayType,
  timeBand: TimeBand
): BusSpeedSegmentLeaderboardEntry[] => {
  if (period === 'daily') {
    return isKeyedByBand(data) ? (data[timeBand] ?? []) : [];
  }
  return isKeyedByDayType(data) ? (data[dayType]?.[timeBand] ?? []) : [];
};

const METERS_PER_MILE = 1609.344;
const SECONDS_PER_HOUR = 3600;

type SpeedFields = Pick<BusSpeedSegmentProperties, 'p50_running_speed_mph' | 'p50_speed_mph'>;

/**
 * Whether an archive's segments carry both speeds, so the map can offer the choice between them
 * (SPEED_MEASURES). Read off the field names tippecanoe lists in the archive's metadata: archives
 * from before dwell had its own layer only have arrival to arrival, and those from between that
 * and the pipeline writing it again only have running speeds.
 */
export const offersSpeedChoice = (fields: string[]): boolean =>
  fields.includes('p50_running_speed_mph') && fields.includes('p50_speed_mph');

/**
 * Which of its speeds a segment is read by. Given `measure`, for an archive carrying both
 * (offersSpeedChoice), that one and no other: there a segment too short for a running speed still
 * has an arrival-to-arrival one, which reads much slower than the running speeds around it.
 * Without, the one the archive has: running, or arrival to arrival in an archive from before
 * there was a running speed (see ArrivalToArrivalSpeeds).
 */
export const segmentSpeedMeasure = (
  segment: Pick<BusSpeedSegmentProperties, 'p50_running_speed_mph'>,
  measure?: SpeedMeasure
): SpeedMeasure => measure ?? (segment.p50_running_speed_mph != null ? 'running' : 'arrival');

/**
 * The segment's median speed, as segmentSpeedMeasure picks it. Undefined for a segment without
 * that speed: for running speed, one too short to time.
 */
export const segmentSpeed = (segment: SpeedFields, measure?: SpeedMeasure): number | undefined =>
  segmentSpeedMeasure(segment, measure) === 'running'
    ? segment.p50_running_speed_mph
    : segment.p50_speed_mph;

/** "12.4 mph", or "No speed" for a segment without one (see segmentSpeed). */
export const formatSegmentSpeed = (segment: SpeedFields, measure?: SpeedMeasure): string => {
  const speed = segmentSpeed(segment, measure);
  return speed == null ? 'No speed' : `${speed.toFixed(1)} mph`;
};

/**
 * A colour ramp read the way the map's linear `interpolate` reads it: the colour at `value`,
 * mixed between the stops either side of it, and clamped at either end.
 */
const rampColor = (stops: [number, string][], value: number): string => {
  const upper = stops.findIndex(([stop]) => value <= stop);
  if (upper === 0) return stops[0][1];
  if (upper === -1) return stops[stops.length - 1][1];
  const [[from, fromColor], [to, toColor]] = [stops[upper - 1], stops[upper]];
  return Color(fromColor)
    .mix(Color(toColor), (value - from) / (to - from))
    .hex()
    .toLowerCase();
};

/**
 * The colour the map draws a segment in when coloured by speed, for the swatch in its popup: the
 * speed ramp, or grey with no speed.
 */
export const segmentSpeedColor = (segment: SpeedFields, measure?: SpeedMeasure): string => {
  const speed = segmentSpeed(segment, measure);
  return speed == null ? NO_SPEED_COLOR : rampColor(SPEED_COLOR_STOPS, speed);
};

const formatMiles = (meters: number): string => `${(meters / METERS_PER_MILE).toFixed(2)} mi`;

/**
 * The segment's median arrival-to-arrival time. Archives from before dwell had its own layer
 * carry it; newer ones carry only the speed, which is the whole segment over it, so it's worked
 * back out from that.
 */
const arrivalTimeSeconds = (
  entry: Pick<BusSpeedSegmentLeaderboardEntry, 'segment_length_m' | 'p50_total_time_seconds'> &
    Pick<BusSpeedSegmentProperties, 'p50_speed_mph'>
): number | undefined => {
  if (entry.p50_total_time_seconds != null) return entry.p50_total_time_seconds;
  if (entry.segment_length_m == null || !entry.p50_speed_mph) return undefined;
  return Math.round(
    (entry.segment_length_m / METERS_PER_MILE / entry.p50_speed_mph) * SECONDS_PER_HOUR
  );
};

/**
 * "0.19 mi · 42s" -- the two numbers the segment's speed is computed from (see
 * segmentSpeedMeasure): the running length and median running time, or the whole segment and its
 * arrival-to-arrival time. Shared by leaderboard rows and map features; undefined for a segment
 * without that speed, and for files published before the pipeline started writing them.
 */
export const segmentDistanceAndTime = (
  entry: Pick<
    BusSpeedSegmentLeaderboardEntry,
    | 'running_length_m'
    | 'p50_running_time_seconds'
    | 'p50_running_speed_mph'
    | 'segment_length_m'
    | 'p50_total_time_seconds'
  > &
    Pick<BusSpeedSegmentProperties, 'p50_speed_mph'>,
  measure?: SpeedMeasure
): string | undefined => {
  const [meters, seconds] =
    segmentSpeedMeasure(entry, measure) === 'running'
      ? [entry.running_length_m, entry.p50_running_time_seconds]
      : [entry.segment_length_m, arrivalTimeSeconds(entry)];
  if (meters == null || seconds == null) return undefined;
  return `${formatMiles(meters)} · ${getFormattedTimeString(seconds)}`;
};

/**
 * Why a segment has no speed, for its popup: almost always that its stops are too close together
 * to time running speed, as LAMP's times leave out about 90m around them. Arrival to arrival
 * times every segment, so there it's too few trips.
 */
export const noSpeedReason = (
  segment: Pick<BusSpeedSegmentProperties, 'segment_length_m'>,
  measure?: SpeedMeasure
): string =>
  measure !== 'arrival' &&
  segment.segment_length_m != null &&
  segment.segment_length_m < MIN_RUNNING_SPEED_SEGMENT_M
    ? `Stops ${formatMiles(segment.segment_length_m)} apart, too close together to time.`
    : 'Too few trips with usable times to give a speed.';

/** " this week" or " this month", to follow "Median of 40 trips"; nothing for a single day. */
export const periodSuffix = (period: Period): string =>
  period === 'daily' ? '' : ` this ${period === 'weekly' ? 'week' : 'month'}`;

/** "25s", or "1m 05s" for a long hold. */
export const formatDwell = (seconds: number): string => getFormattedTimeString(seconds);

/**
 * "25s" -- in an archive published before dwell had a layer of its own, the median time buses
 * spent at a segment's first stop, which its speed counts. Undefined for newer archives, whose
 * speeds leave it out, and for zero, which says nothing about the stop: it can mean most buses
 * pass without stopping, or that trips start there, since a trip's layover at its first stop
 * isn't counted as dwell.
 */
export const segmentDwell = (
  segment: Pick<BusSpeedSegmentProperties, 'median_dwell_seconds'>
): string | undefined =>
  segment.median_dwell_seconds ? formatDwell(segment.median_dwell_seconds) : undefined;

const formatSpeed = (speed: number): string => speed.toFixed(speed < 10 ? 1 : 0);

/**
 * How much longer the segment's median trip took than in light traffic (its free-flow running time,
 * see BusSpeedSegmentProperties): as a ratio, and in seconds. Undefined without a free-flow time,
 * and for a segment with no running speed: one too short to time, whose few seconds of running
 * time would make the ratio noise. Seconds can be negative, as the early morning can run faster.
 */
export const segmentDelay = (
  segment: Pick<
    BusSpeedSegmentProperties,
    'p50_running_speed_mph' | 'p50_running_time_seconds' | 'free_flow_running_time_seconds'
  >
): { ratio: number; seconds: number } | undefined => {
  const { p50_running_speed_mph, p50_running_time_seconds, free_flow_running_time_seconds } =
    segment;
  if (p50_running_speed_mph == null || p50_running_time_seconds == null) return undefined;
  if (!free_flow_running_time_seconds) return undefined;
  return {
    ratio: p50_running_time_seconds / free_flow_running_time_seconds,
    seconds: p50_running_time_seconds - free_flow_running_time_seconds,
  };
};

type DelayFields = Parameters<typeof segmentDelay>[0];

/** Whether a delay is more than noise: at least a second, and 5% over light traffic. */
const isNoticeable = (delay: { ratio: number; seconds: number }): boolean =>
  delay.seconds >= 1 && delay.ratio >= 1.05;

/**
 * "21s slower than in light traffic (1.6×)", or "About as fast as in light traffic" within a
 * second or 5% of it, including where it ran faster. Undefined where segmentDelay is. For the
 * Delay row of a popup led by the speed; led by the delay, see formatDelayRatio.
 */
export const formatSegmentDelay = (segment: DelayFields): string | undefined => {
  const delay = segmentDelay(segment);
  if (!delay) return undefined;
  if (!isNoticeable(delay)) return 'About as fast as in light traffic';
  return `${getFormattedTimeString(delay.seconds)} slower than in light traffic (${delay.ratio.toFixed(1)}×)`;
};

/**
 * "1.6×" -- the segment's median running time over its light-traffic time, as the delay ramp
 * reads it, or "No figure" without one (see segmentDelay). Leads the popup when the map is
 * coloured by delay, the way the speed does when it's coloured by speed.
 */
export const formatDelayRatio = (segment: DelayFields): string => {
  const delay = segmentDelay(segment);
  return delay ? `${delay.ratio.toFixed(1)}×` : 'No figure';
};

/**
 * "21s" -- how much longer the median trip took than in light traffic, for the row under that
 * ratio. Undefined within a second or 5% of light traffic, where the ratio says it all, and
 * where segmentDelay is.
 */
export const formatDelaySeconds = (segment: DelayFields): string | undefined => {
  const delay = segmentDelay(segment);
  return delay && isNoticeable(delay) ? getFormattedTimeString(delay.seconds) : undefined;
};

/** "17s" -- the segment's median running time in light traffic. Undefined where segmentDelay is. */
export const segmentFreeFlowTime = (segment: DelayFields): string | undefined => {
  const { free_flow_running_time_seconds } = segment;
  return segmentDelay(segment) && free_flow_running_time_seconds
    ? getFormattedTimeString(free_flow_running_time_seconds)
    : undefined;
};

/**
 * The colour the map draws a segment in when coloured by delay, for the swatch in its popup: the
 * delay ramp over its ratio to light traffic, or grey without one.
 */
export const segmentDelayColor = (segment: DelayFields): string => {
  const delay = segmentDelay(segment);
  return delay ? rampColor(DELAY_COLOR_STOPS, delay.ratio) : NO_SPEED_COLOR;
};

/**
 * Why a segment has no delay figure, for its popup: it has no running speed to compare (see
 * noSpeedReason), or no light-traffic time, for want of trips in those hours.
 */
export const noDelayReason = (
  segment: Pick<BusSpeedSegmentProperties, 'p50_running_speed_mph' | 'segment_length_m'>
): string =>
  segment.p50_running_speed_mph == null
    ? noSpeedReason(segment, 'running')
    : `Too few trips ${FREE_FLOW_HOURS} to compare against.`;

/**
 * "2.1-9.0 mph" -- the speeds eight in ten trips fell between, slowest first, of the speed
 * segmentSpeedMeasure picks: enough to tell a section that's always slow from one a few trips
 * hold up. Undefined for tiles published without them, and for a segment with too few trips to
 * say. Never for arrival to arrival where the archive also has running speeds, as the pipeline
 * leaves that range out of those tiles.
 */
export const segmentSpeedRange = (
  segment: Pick<
    BusSpeedSegmentProperties,
    | 'p50_running_speed_mph'
    | 'p10_running_speed_mph'
    | 'p90_running_speed_mph'
    | 'p10_speed_mph'
    | 'p90_speed_mph'
  >,
  measure?: SpeedMeasure
): string | undefined => {
  const running = segmentSpeedMeasure(segment, measure) === 'running';
  const fastest = running ? segment.p10_running_speed_mph : segment.p10_speed_mph;
  const slowest = running ? segment.p90_running_speed_mph : segment.p90_speed_mph;
  if (fastest == null || slowest == null) return undefined;
  return `${formatSpeed(slowest)}–${formatSpeed(fastest)} mph`;
};

/**
 * Every `shared_routes` a pooled segment could carry with all of its routes among `routeIds`:
 * each combination of two or more, sorted and comma-joined as the pipeline writes them ("749,751"
 * for SL4/SL5). A plain string sort, as there, so "19,8" rather than "8,19".
 */
export const sharedRouteKeys = (routeIds: string[]): string[] =>
  [...new Set(routeIds)]
    .toSorted()
    .reduce<string[][]>(
      (combinations, routeId) => [
        ...combinations,
        ...combinations.map((combination) => [...combination, routeId]),
      ],
      [[]]
    )
    .filter((combination) => combination.length > 1)
    .map((combination) => combination.join(','));

/** The feature that stands in for every route on its stop pair (see `shared_routes`). */
export const isPooledSegment = (
  segment: Pick<BusSpeedSegmentProperties, 'route_id' | 'shared_routes'>
): boolean => segment.route_id === segment.shared_routes;

/** Route names in the order a rider would list them: SL1 before SL2, 9 before 10. */
export const compareRouteNames = (a: string, b: string): number =>
  a.localeCompare(b, 'en', { numeric: true });

const sumOf = <T>(items: T[], pick: (item: T) => number): number =>
  items.reduce((total, item) => total + pick(item), 0);

/** A dwell point's figures, for the stop's popup. */
export const dwellFromPoint = (point: BusDwellProperties): StopDwell => ({
  route_id: point.route_id,
  median_dwell_seconds: point.median_dwell_seconds,
  p90_dwell_seconds: point.p90_dwell_seconds,
  n_trips: point.n_dwells,
});

/**
 * The dwell an older archive's segment carries for its first stop, for that stop's popup.
 * Undefined for a pooled segment, which repeats its routes, and wherever segmentDwell is.
 */
export const dwellFromSegment = (segment: BusSpeedSegmentProperties): StopDwell | undefined =>
  !isPooledSegment(segment) && segmentDwell(segment) && segment.median_dwell_seconds
    ? {
        route_id: segment.route_id,
        median_dwell_seconds: segment.median_dwell_seconds,
        n_trips: segment.n_traversals,
      }
    : undefined;

/**
 * Seconds buses spent at a segment's first stop, which its arrival-to-arrival speed counts, off
 * that stop's dwell points (`dwells`, one per route). A route's segment takes its own route's. A
 * pooled one has no dwell point, so it takes its routes' medians averaged by their trips, rounded
 * to the 5 seconds dwell is published in. Undefined with no dwell there, as at a trip's first stop,
 * and for zero (see segmentDwell).
 */
export const fromStopDwellSeconds = (
  segment: Pick<BusSpeedSegmentProperties, 'route_id' | 'shared_routes'>,
  dwells: StopDwell[] = []
): number | undefined => {
  const routeIds = isPooledSegment(segment) ? segment.route_id.split(',') : [segment.route_id];
  const counted = dwells.filter((dwell) => routeIds.includes(dwell.route_id) && dwell.n_trips > 0);
  const trips = sumOf(counted, (dwell) => dwell.n_trips);
  if (!trips) return undefined;
  const mean = sumOf(counted, (dwell) => dwell.median_dwell_seconds * dwell.n_trips) / trips;
  return Math.round(mean / 5) * 5 || undefined;
};

/**
 * A stop's dwell, one row per route in route order. Where a route has more than one -- in an
 * older archive, a segment per next stop where the route branches; in either, the stop served in
 * both directions -- the one with the most trips speaks for it. A feature comes back once per
 * tile it's in, so duplicates are expected.
 */
export const stopDwellsByRoute = (dwells: (StopDwell | undefined)[]): StopDwell[] => {
  const busiest = new Map<string, StopDwell>();
  for (const dwell of dwells) {
    if (!dwell) continue;
    const current = busiest.get(dwell.route_id);
    if (!current || dwell.n_trips > current.n_trips) busiest.set(dwell.route_id, dwell);
  }
  return [...busiest.values()].toSorted((a, b) =>
    compareRouteNames(getBusRouteDisplayName(a.route_id), getBusRouteDisplayName(b.route_id))
  );
};

export interface GroupedBusSpeedLeaderboardEntry extends BusSpeedLeaderboardEntry {
  total_dwell: number;
  n_dwell_stops: number;
  /** Days any raw route_id behind this label had speed data: the most of any one of them. */
  n_days: number;
  /** Whether any raw route_id behind this curated label is a Frequent Bus Route. */
  isFrequentRoute: boolean;
}

const FREQUENT_BUS_ROUTES = new Set(FREQUENT_BUS_ROUTE_IDS);

/**
 * The battery share of several routes' trips together, each weighted by the trips it sampled,
 * the same way the API pools the days of one route (_rollup_fleet_fields). Empty if none of them
 * has fleet data.
 */
const poolBatteryShare = (
  entries: BusSpeedLeaderboardEntry[]
): Pick<BusSpeedLeaderboardEntry, 'fleet_trips' | 'pct_battery_trips'> => {
  const sampled = entries.filter((entry) => entry.fleet_trips && entry.pct_battery_trips != null);
  if (sampled.length === 0) return {};
  const fleetTrips = sumOf(sampled, (entry) => entry.fleet_trips ?? 0);
  const batteryShare =
    sumOf(sampled, (entry) => (entry.pct_battery_trips ?? 0) * (entry.fleet_trips ?? 0)) /
    fleetTrips;
  return { fleet_trips: fleetTrips, pct_battery_trips: batteryShare };
};

/**
 * Each of `fields` summed over the entries that have it, and left off when none does, so a range
 * from before the pipeline counted it reads as unmeasured rather than as zero.
 */
const sumPresent = <F extends HeadwayField | keyof BusTripCounts>(
  entries: BusSpeedLeaderboardEntry[],
  fields: readonly F[]
): Partial<Record<F, number>> => {
  const sums: Partial<Record<F, number>> = {};
  fields.forEach((field) => {
    const counted = entries.filter((entry) => entry[field] != null);
    if (counted.length) sums[field] = sumOf(counted, (entry) => entry[field] ?? 0);
  });
  return sums;
};

/**
 * Each headway count summed over the Frequent Bus Routes among `entries` that have it (116 of
 * 114/116/117), as on the route overview, so a timetabled route's longer headways don't count toward
 * a frequent one. Left off when none has it, so a label with no frequent routes, or a range before the
 * counts start, has no headway share to rank by.
 */
const poolFrequentHeadways = (
  entries: BusSpeedLeaderboardEntry[]
): Partial<Record<HeadwayField, number>> =>
  sumPresent(
    entries.filter((entry) => FREQUENT_BUS_ROUTES.has(entry.route)),
    HEADWAY_FIELDS
  );

const TRIP_COUNT_FIELDS = [
  'scheduled_trips',
  'unobserved_trips',
] as const satisfies readonly (keyof BusTripCounts)[];

/** Several routes' figures as one, pooled the way groupLeaderboardByBusRoute describes. */
const poolRoutes = (
  route: string,
  members: BusSpeedLeaderboardEntry[]
): GroupedBusSpeedLeaderboardEntry => ({
  route,
  miles_covered: sumOf(members, (entry) => entry.miles_covered),
  total_time: sumOf(members, (entry) => entry.total_time),
  count: sumOf(members, (entry) => entry.count),
  n_traversals: sumOf(members, (entry) => entry.n_traversals),
  total_dwell: sumOf(members, (entry) => entry.total_dwell ?? 0),
  n_dwell_stops: sumOf(members, (entry) => entry.n_dwell_stops ?? 0),
  n_days: Math.max(0, ...members.map((entry) => entry.n_days ?? 0)),
  ...poolBatteryShare(members),
  ...poolFrequentHeadways(members),
  ...sumPresent(members, TRIP_COUNT_FIELDS),
  isFrequentRoute: members.some((entry) => FREQUENT_BUS_ROUTES.has(entry.route)),
});

/**
 * The API ranks raw GTFS route_ids, but the rest of the dashboard shows curated BusRoute labels
 * (SL4/SL5, 114/116/117, ...), so the leaderboard would otherwise list 751 and 749 as separate
 * "SL4" and "SL5" rows. Summing miles_covered/total_time per label keeps the speed a true
 * weighted average, same as the per-route speed page does for composites, and the battery share
 * is pooled by trips the same way. Dwell is summed too, so its averages stay weighted by stops.
 * Headway counts are pooled from the label's Frequent Bus Routes only (see poolFrequentHeadways), and
 * trip counts from all of them, so its dropped-trip rate is pooled over trips.
 * Routes under one label run on the same days, so the label's days of service are the most of any
 * one route's, not their sum. `date` picks which labels were in service (see getBusRouteGroup).
 * Unordered: rankLeaderboard sorts by whichever metric is picked.
 */
export const groupLeaderboardByBusRoute = (
  entries: BusSpeedLeaderboardEntry[],
  date: string
): GroupedBusSpeedLeaderboardEntry[] => {
  const groups = new Map<string, BusSpeedLeaderboardEntry[]>();
  for (const entry of entries) {
    const route = getBusRouteGroup(entry.route, date);
    groups.set(route, [...(groups.get(route) ?? []), entry]);
  }
  return [...groups].map(([route, members]) => poolRoutes(route, members));
};

/**
 * Every route in `routes` (labels from groupLeaderboardByBusRoute) pooled into one, for the
 * MBTA-wide figure each ranking is read against. Pooled from the raw route_ids rather than the
 * labels, so headways still come from Frequent Bus Routes only. Routes a metric leaves off its
 * ranking, or sets aside, still count, as they're part of the system all the same.
 */
export const poolSystemWide = (
  entries: BusSpeedLeaderboardEntry[],
  routes: GroupedBusSpeedLeaderboardEntry[],
  date: string
): GroupedBusSpeedLeaderboardEntry => {
  const labels = new Set(routes.map((entry) => entry.route));
  return poolRoutes(
    SYSTEM_WIDE_ROUTE,
    entries.filter((entry) => labels.has(getBusRouteGroup(entry.route, date)))
  );
};

/** The system-wide figure on a ranking, or undefined where the metric has none to give. */
export const systemWideFigure = (
  pooled: GroupedBusSpeedLeaderboardEntry,
  metric: LeaderboardMetricConfig
): RankedBusRoute | undefined => {
  const value = metric.value(pooled);
  return value === undefined
    ? undefined
    : {
        route: pooled.route,
        value,
        detail: metric.detail?.(pooled),
        isFrequentRoute: pooled.isFrequentRoute,
      };
};

export interface RankedBusRoute {
  route: string;
  value: number;
  /** See LeaderboardMetricConfig's `detail`. */
  detail?: string;
  isFrequentRoute: boolean;
}

/** The routes `metric` has a figure for, in its order (see LeaderboardMetricConfig). */
export const rankLeaderboard = (
  entries: GroupedBusSpeedLeaderboardEntry[],
  metric: LeaderboardMetricConfig
): RankedBusRoute[] =>
  entries
    .flatMap((entry) => {
      const value = metric.value(entry);
      return value === undefined
        ? []
        : [
            {
              route: entry.route,
              value,
              detail: metric.detail?.(entry),
              isFrequentRoute: entry.isFrequentRoute,
            },
          ];
    })
    .toSorted((a, b) => (metric.order === 'ascending' ? a.value - b.value : b.value - a.value));

/** What a ranking's bars are drawn against: the list's largest figure, and the system's. */
export interface LeaderboardScale {
  max: number;
  system?: number;
}

/**
 * The scale for a ranking's bars, from every figure it shows, so it holds still as "Show all"
 * expands the list. Undefined where there's nothing above zero to draw.
 */
export const leaderboardScale = (
  routes: RankedBusRoute[],
  system: number | undefined
): LeaderboardScale | undefined => {
  const max = Math.max(0, system ?? 0, ...routes.map((route) => route.value));
  return max > 0 ? { max, system } : undefined;
};

/**
 * Whether a route ranks ahead of the system figure: slower than it on speed, more bunched, more
 * battery-electric and so on, whichever end the list starts from.
 */
export const ranksAheadOfSystem = (
  value: number,
  system: number | undefined,
  metric: LeaderboardMetricConfig
): boolean =>
  system !== undefined && (metric.order === 'ascending' ? value < system : value > system);
