import dayjs from 'dayjs';
import { DATE_FORMAT } from '../../common/constants/dates';
import { rtStations } from '../../common/constants/stations';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { getStationDistance } from '../../common/utils/stationDistances';
import type { DayType, DirectionFilter, Period, TimeBand } from '../busspeedmap/types';
import { DAY_TYPES, DIRECTION_IDS, TIME_BANDS } from '../busspeedmap/constants';
import { periodEnd, periodStart } from '../busspeedmap/utils';
import { MIN_TRIPS } from './constants';
import type {
  SegmentFeature,
  SegmentKey,
  SegmentSpeed,
  SpeedMapDay,
  SpeedMapGeometry,
  StationFeature,
} from './types';

export const segmentKey = (directionId: number, from: string, to: string): SegmentKey =>
  `${directionId}|${from}|${to}`;

/** The days of the period around `date` that have happened, through `maxDate`. */
export const periodDays = (date: string, period: Period, maxDate: string): string[] => {
  const days: string[] = [];
  const end = periodEnd(date, period) < maxDate ? periodEnd(date, period) : maxDate;
  for (let day = dayjs(periodStart(date, period)); !day.isAfter(end); day = day.add(1, 'day')) {
    days.push(day.format(DATE_FORMAT));
  }
  return days;
};

const HOUR = 3600;

/** The bus map's time bands (TIME_BANDS), by when a trip left, in seconds into its service day. */
export const timeBandOf = (secondsIntoDay: number): Exclude<TimeBand, 'all_day'> => {
  if (secondsIntoDay < 7 * HOUR) return 'early_am';
  if (secondsIntoDay < 9 * HOUR) return 'am_peak';
  if (secondsIntoDay < 16 * HOUR) return 'midday';
  if (secondsIntoDay < 18.5 * HOUR) return 'pm_peak';
  if (secondsIntoDay < 22 * HOUR) return 'evening';
  return 'late_night';
};

/** Linear between the two nearest ranks, as pandas' quantile is. `sorted` must be non-empty. */
export const quantile = (sorted: number[], q: number): number => {
  const position = (sorted.length - 1) * q;
  const below = Math.floor(position);
  const lower = sorted[below] ?? 0;
  const upper = sorted[Math.ceil(position)] ?? lower;
  return lower + (upper - lower) * (position - below);
};

const mphFor = (miles: number | undefined, seconds: number) =>
  miles !== undefined && seconds > 0 ? (miles * HOUR) / seconds : undefined;

interface SummarizeOptions {
  period: Period;
  dayType: DayType;
  timeBand: TimeBand;
}

/**
 * Each segment's trips over the days and time band on screen, pooled into one median. A single
 * day is whatever type it is; a week keeps only the days of the type picked.
 */
export const summarizeSegments = (
  days: SpeedMapDay[],
  { line, period, dayType, timeBand }: SummarizeOptions & { line: RapidTransitLineShort }
): Map<SegmentKey, SegmentSpeed> => {
  const pooled = new Map<SegmentKey, { from: string; to: string; dir: number; times: number[] }>();
  days
    .filter((day) => period === 'daily' || day.day_type === dayType)
    .forEach((day) =>
      day.segments.forEach((segment) => {
        const key = segmentKey(segment.direction_id, segment.from_station, segment.to_station);
        const entry = pooled.get(key) ?? {
          from: segment.from_station,
          to: segment.to_station,
          dir: segment.direction_id,
          times: [],
        };
        segment.travel_times.forEach((seconds, i) => {
          const departed = segment.departures[i];
          if (
            timeBand === 'all_day' ||
            (departed !== undefined && timeBandOf(departed) === timeBand)
          ) {
            entry.times.push(seconds);
          }
        });
        pooled.set(key, entry);
      })
    );

  const speeds = new Map<SegmentKey, SegmentSpeed>();
  pooled.forEach(({ from, to, dir, times }, key) => {
    if (times.length < MIN_TRIPS) return;
    const sorted = times.toSorted((a, b) => a - b);
    const distanceMiles = getStationDistance(line, from, to);
    const medianSeconds = quantile(sorted, 0.5);
    speeds.set(key, {
      key,
      fromStation: from,
      toStation: to,
      directionId: dir,
      trips: sorted.length,
      medianSeconds,
      distanceMiles,
      mph: mphFor(distanceMiles, medianSeconds),
      slowMph: mphFor(distanceMiles, quantile(sorted, 0.75)),
      fastMph: mphFor(distanceMiles, quantile(sorted, 0.25)),
    });
  });
  return speeds;
};

export const isRapidTransitLineShort = (line: string): line is RapidTransitLineShort =>
  Object.hasOwn(rtStations, line);

/** The card's title, as "Northbound · Weekdays · AM peak, 7–9 AM". A day is named instead of its type. */
export const speedMapSummary = ({
  direction,
  date,
  period,
  dayType,
  timeBand,
}: SummarizeOptions & { direction: string | undefined; date: string }): string => {
  const band = TIME_BANDS.find(({ key }) => key === timeBand);
  return [
    direction,
    period === 'daily'
      ? dayjs(date).format('dddd')
      : DAY_TYPES.find(({ key }) => key === dayType)?.label,
    band && (band.key === 'all_day' ? band.label : `${band.label}, ${band.hours}`),
  ]
    .filter(Boolean)
    .join(' · ');
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The speed map's inbound/outbound filter in the line's words from stations.json. Inbound is GTFS
 * direction 1, as on the bus map: eastbound on the Green Line, northbound on the rest.
 */
export const directionLabels = (line: RapidTransitLineShort): Record<DirectionFilter, string> => {
  const { direction, gtfs_direction_id: gtfsIds } = rtStations[line];
  const nameFor = (gtfsId: number) => {
    const key = gtfsIds?.['0'] === gtfsId ? '0' : '1';
    return capitalize(direction[key]);
  };
  return { inbound: nameFor(DIRECTION_IDS.inbound), outbound: nameFor(DIRECTION_IDS.outbound) };
};

export const stationName = (line: RapidTransitLineShort, stationId: string): string =>
  rtStations[line].stations.find(({ station }) => station === stationId)?.stop_name ?? stationId;

const isSegmentFeature = (feature: SegmentFeature | StationFeature): feature is SegmentFeature =>
  feature.properties.kind === 'segment';

const isStationFeature = (feature: SegmentFeature | StationFeature): feature is StationFeature =>
  feature.properties.kind === 'station';

export const lineSegments = (
  geometry: SpeedMapGeometry,
  line: RapidTransitLineShort,
  directionId: number
): SegmentFeature[] =>
  geometry.features
    .filter(isSegmentFeature)
    .filter(
      ({ properties }) => properties.line === line && properties.direction_id === directionId
    );

export const lineStations = (
  geometry: SpeedMapGeometry,
  line: RapidTransitLineShort
): StationFeature[] =>
  geometry.features
    .filter(isStationFeature)
    .filter(({ properties }) => properties.lines.split(',').includes(line));

/** [west, south, east, north] around every point of `features`. */
export const boundsOf = (
  features: SegmentFeature[]
): [number, number, number, number] | undefined => {
  const points = features.flatMap(({ geometry }) => geometry.coordinates);
  if (points.length === 0) return undefined;
  const lons = points.map(([lon]) => lon);
  const lats = points.map(([, lat]) => lat);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
};
