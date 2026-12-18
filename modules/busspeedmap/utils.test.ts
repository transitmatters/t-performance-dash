import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BusSpeedLeaderboardEntry } from '../../common/types/dataPoints';
import { getBusRouteGroup } from '../../common/utils/stations';
import {
  DELAY_COLOR_STOPS,
  LEADERBOARD_METRICS,
  MIN_SCHEDULED_TRIPS,
  NO_SPEED_COLOR,
  SPEED_COLOR_STOPS,
} from './constants';
import type {
  BusDwellProperties,
  BusSpeedSegmentLeaderboardEntry,
  BusSpeedSegmentProperties,
  LeaderboardMetric,
  StopDwell,
} from './types';
import {
  canStepPeriod,
  clampDate,
  directionAndDaysLabel,
  dwellFromPoint,
  dwellFromSegment,
  formatDelayRatio,
  formatDelaySeconds,
  formatSegmentDelay,
  formatSegmentSpeed,
  fromStopDwellSeconds,
  groupLeaderboardByBusRoute,
  inProgressThrough,
  isPeriodInProgress,
  isPooledSegment,
  leaderboardScale,
  noDelayReason,
  noSpeedReason,
  offersSpeedChoice,
  periodEnd,
  periodLabel,
  periodStart,
  periodSuffix,
  poolSystemWide,
  rankLeaderboard,
  ranksAheadOfSystem,
  segmentDelay,
  segmentDelayColor,
  segmentDistanceAndTime,
  segmentDwell,
  segmentFreeFlowTime,
  segmentSpeed,
  segmentSpeedColor,
  segmentSpeedMeasure,
  segmentSpeedRange,
  sharedRouteKeys,
  stepPeriod,
  stopDwellsByRoute,
  systemWideFigure,
} from './utils';

const metricByKey = (key: LeaderboardMetric) => {
  const metric = LEADERBOARD_METRICS.find((option) => option.key === key);
  if (!metric) throw new Error(`No metric ${key}`);
  return metric;
};
const SPEED = metricByKey('speed');
const DWELL = metricByKey('dwell');
const BATTERY = metricByKey('battery');
const BUNCHED = metricByKey('bunched');
const RELIABILITY = metricByKey('reliability');
const DROPPED = metricByKey('dropped');

const entry = (
  overrides: Partial<BusSpeedSegmentLeaderboardEntry> = {}
): BusSpeedSegmentLeaderboardEntry => ({
  route_id: '28',
  direction_id: 1,
  from_stop_name: 'A',
  to_stop_name: 'B',
  p50_running_speed_mph: 4.0,
  n_traversals: 40,
  n_interpolated: 0,
  ...overrides,
});

describe('segmentDistanceAndTime', () => {
  it('formats the running length and time', () => {
    expect(
      segmentDistanceAndTime(
        entry({ segment_length_m: 402, running_length_m: 312, p50_running_time_seconds: 112 })
      )
    ).toBe('0.19 mi · 1m 52s');
  });

  it('keeps short times in seconds', () => {
    expect(
      segmentDistanceAndTime(entry({ running_length_m: 161, p50_running_time_seconds: 45 }))
    ).toBe('0.10 mi · 45s');
  });

  it('falls back to the whole segment and its arrival-to-arrival time in older files', () => {
    expect(
      segmentDistanceAndTime(
        entry({
          segment_length_m: 402,
          p50_total_time_seconds: 112,
          p50_running_speed_mph: undefined,
        })
      )
    ).toBe('0.25 mi · 1m 52s');
  });

  it('is undefined for a segment too short to time, and files published without the fields', () => {
    expect(segmentDistanceAndTime(entry({ segment_length_m: 100 }))).toBeUndefined();
    expect(segmentDistanceAndTime(entry())).toBeUndefined();
    expect(segmentDistanceAndTime(entry({ p50_total_time_seconds: 112 }))).toBeUndefined();
  });

  it('gives the whole segment and its arrival-to-arrival time with arrival', () => {
    const both = entry({
      segment_length_m: 402,
      running_length_m: 312,
      p50_running_time_seconds: 60,
      p50_total_time_seconds: 112,
    });
    expect(segmentDistanceAndTime(both, 'arrival')).toBe('0.25 mi · 1m 52s');
  });

  it('works the arrival-to-arrival time back out of the speed where only that is published', () => {
    expect(
      segmentDistanceAndTime(
        { ...entry({ segment_length_m: 402, running_length_m: 312 }), p50_speed_mph: 8 },
        'arrival'
      )
    ).toBe('0.25 mi · 1m 52s');
  });

  it('gives no arrival-to-arrival time with running, where the archive has both', () => {
    const short = {
      ...entry({ segment_length_m: 98, p50_running_speed_mph: undefined }),
      p50_speed_mph: 4,
    };
    expect(segmentDistanceAndTime(short)).toBe('0.06 mi · 55s');
    expect(segmentDistanceAndTime(short, 'running')).toBeUndefined();
  });
});

describe('offersSpeedChoice', () => {
  it('is true only for an archive carrying both speeds', () => {
    expect(offersSpeedChoice(['route_id', 'p50_running_speed_mph', 'p50_speed_mph'])).toBe(true);
    expect(offersSpeedChoice(['route_id', 'p50_running_speed_mph'])).toBe(false);
    expect(offersSpeedChoice(['route_id', 'p50_speed_mph'])).toBe(false);
    expect(offersSpeedChoice([])).toBe(false);
  });
});

describe('segmentSpeed', () => {
  it('takes the running speed', () => {
    expect(segmentSpeed({ p50_running_speed_mph: 16.7 })).toBe(16.7);
  });

  it('falls back to arrival to arrival in older archives', () => {
    expect(segmentSpeed({ p50_speed_mph: 11.2 })).toBe(11.2);
  });

  it('is undefined for a segment too short to time', () => {
    expect(segmentSpeed({})).toBeUndefined();
    expect(formatSegmentSpeed({})).toBe('No speed');
  });

  it('formats to a tenth', () => {
    expect(formatSegmentSpeed({ p50_running_speed_mph: 16 })).toBe('16.0 mph');
  });

  it('takes only arrival to arrival with arrival', () => {
    const both = { p50_running_speed_mph: 16.7, p50_speed_mph: 11.2 };
    expect(segmentSpeed(both, 'arrival')).toBe(11.2);
    expect(formatSegmentSpeed(both, 'arrival')).toBe('11.2 mph');
    expect(segmentSpeed({ p50_running_speed_mph: 16.7 }, 'arrival')).toBeUndefined();
  });

  it('takes only the running speed with running, where the archive has both', () => {
    // A segment too short for a running speed, which still has an arrival-to-arrival one.
    expect(segmentSpeed({ p50_speed_mph: 4 }, 'running')).toBeUndefined();
    expect(formatSegmentSpeed({ p50_speed_mph: 4 }, 'running')).toBe('No speed');
    expect(segmentSpeed({ p50_running_speed_mph: 16.7, p50_speed_mph: 11.2 }, 'running')).toBe(
      16.7
    );
  });
});

describe('segmentSpeedMeasure', () => {
  it('is the measure given, where the archive has both', () => {
    expect(segmentSpeedMeasure({}, 'running')).toBe('running');
    expect(segmentSpeedMeasure({ p50_running_speed_mph: 16.7 }, 'arrival')).toBe('arrival');
  });

  it('is the speed the segment has otherwise', () => {
    expect(segmentSpeedMeasure({ p50_running_speed_mph: 16.7 })).toBe('running');
    expect(segmentSpeedMeasure({})).toBe('arrival');
  });
});

describe('segmentSpeedColor', () => {
  it('reads the ramp the way the map does, clamped at either end', () => {
    const [[slowest, slowColor], [nextSpeed, nextColor]] = SPEED_COLOR_STOPS;
    const [fastest, fastColor] = SPEED_COLOR_STOPS[SPEED_COLOR_STOPS.length - 1];
    expect(segmentSpeedColor({ p50_running_speed_mph: slowest - 2 })).toBe(slowColor);
    expect(segmentSpeedColor({ p50_running_speed_mph: nextSpeed })).toBe(nextColor);
    expect(segmentSpeedColor({ p50_running_speed_mph: fastest + 10 })).toBe(fastColor);
  });

  it('mixes between neighbouring stops', () => {
    // Halfway from #a50026 to #f46d43.
    expect(segmentSpeedColor({ p50_running_speed_mph: 6.5 })).toBe('#cd3735');
  });

  it('falls back to the older speed, then to grey', () => {
    expect(segmentSpeedColor({ p50_speed_mph: 4 })).toBe(SPEED_COLOR_STOPS[0][1]);
    expect(segmentSpeedColor({})).toBe(NO_SPEED_COLOR);
  });

  it('matches the strict ramp with running, where the archive has both', () => {
    expect(segmentSpeedColor({ p50_speed_mph: 4 }, 'running')).toBe(NO_SPEED_COLOR);
  });
});

describe('noSpeedReason', () => {
  it('says the stops are too close together when they are', () => {
    expect(noSpeedReason({ segment_length_m: 98 })).toBe(
      'Stops 0.06 mi apart, too close together to time.'
    );
  });

  it('says there were too few usable trips otherwise', () => {
    expect(noSpeedReason({ segment_length_m: 400 })).toBe(
      'Too few trips with usable times to give a speed.'
    );
  });

  it('never blames short stops for arrival to arrival, which times every segment', () => {
    expect(noSpeedReason({ segment_length_m: 98 }, 'arrival')).toBe(
      'Too few trips with usable times to give a speed.'
    );
  });
});

describe('periodSuffix', () => {
  it('names the week or month, and nothing for a day', () => {
    expect(periodSuffix('daily')).toBe('');
    expect(periodSuffix('weekly')).toBe(' this week');
    expect(periodSuffix('monthly')).toBe(' this month');
  });
});

describe('segmentDwell', () => {
  it('formats seconds, and minutes for a long hold', () => {
    expect(segmentDwell({ median_dwell_seconds: 25 })).toBe('25s');
    expect(segmentDwell({ median_dwell_seconds: 1554 })).toBe('25m 54s');
  });

  it('is undefined for tiles published without it', () => {
    expect(segmentDwell({})).toBeUndefined();
  });

  it('is undefined for zero, which can just mean trips start there', () => {
    expect(segmentDwell({ median_dwell_seconds: 0 })).toBeUndefined();
  });
});

describe('sharedRouteKeys', () => {
  it('is empty for a single route', () => {
    expect(sharedRouteKeys(['751'])).toEqual([]);
  });

  it('joins a pair the way the pipeline does', () => {
    expect(sharedRouteKeys(['751', '749'])).toEqual(['749,751']);
  });

  it('lists every combination of two or more', () => {
    expect(sharedRouteKeys(['741', '742', '743', '746']).toSorted()).toEqual(
      [
        '741,742',
        '741,743',
        '741,746',
        '742,743',
        '742,746',
        '743,746',
        '741,742,743',
        '741,742,746',
        '741,743,746',
        '742,743,746',
        '741,742,743,746',
      ].toSorted()
    );
  });

  it('sorts ids as strings, not numbers', () => {
    expect(sharedRouteKeys(['8', '19'])).toEqual(['19,8']);
  });
});

describe('segmentSpeedRange', () => {
  // Running percentiles only ever come with the running median.
  const running = <T extends object>(speeds: T) => ({ p50_running_speed_mph: 12, ...speeds });

  it('runs slowest to fastest, to a tenth under 10 mph and whole above it', () => {
    expect(
      segmentSpeedRange(running({ p90_running_speed_mph: 2.1, p10_running_speed_mph: 9 }))
    ).toBe('2.1–9.0 mph');
    expect(
      segmentSpeedRange(running({ p90_running_speed_mph: 8.4, p10_running_speed_mph: 21 }))
    ).toBe('8.4–21 mph');
  });

  it('falls back to arrival to arrival in older archives', () => {
    expect(segmentSpeedRange({ p90_speed_mph: 2.1, p10_speed_mph: 9 })).toBe('2.1–9.0 mph');
  });

  it('is undefined for tiles published without it', () => {
    expect(segmentSpeedRange({})).toBeUndefined();
  });

  it('is undefined for a segment with too few trips to say', () => {
    expect(segmentSpeedRange(running({ p90_running_speed_mph: 8.4 }))).toBeUndefined();
  });

  it('takes only the arrival-to-arrival range with arrival', () => {
    const both = running({
      p90_running_speed_mph: 8.4,
      p10_running_speed_mph: 21,
      p90_speed_mph: 2.1,
      p10_speed_mph: 9,
    });
    expect(segmentSpeedRange(both, 'arrival')).toBe('2.1–9.0 mph');
    expect(
      segmentSpeedRange(
        running({ p90_running_speed_mph: 8.4, p10_running_speed_mph: 21 }),
        'arrival'
      )
    ).toBeUndefined();
  });

  it('takes no arrival-to-arrival range with running, where the archive has both', () => {
    expect(segmentSpeedRange({ p90_speed_mph: 2.1, p10_speed_mph: 9 }, 'running')).toBeUndefined();
  });
});

describe('segmentDelay', () => {
  const timed = { p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 };

  it('compares the median running time with free flow', () => {
    expect(segmentDelay({ ...timed, free_flow_running_time_seconds: 35 })).toEqual({
      ratio: 1.6,
      seconds: 21,
    });
  });

  it('is negative where the median ran faster than free flow', () => {
    expect(segmentDelay({ ...timed, free_flow_running_time_seconds: 60 })?.seconds).toBe(-4);
  });

  it('is undefined without a free-flow time, as in archives published before it', () => {
    expect(segmentDelay(timed)).toBeUndefined();
    expect(segmentDelay({ ...timed, free_flow_running_time_seconds: 0 })).toBeUndefined();
  });

  it('is undefined for a segment too short to time', () => {
    expect(
      segmentDelay({ p50_running_time_seconds: 6, free_flow_running_time_seconds: 3 })
    ).toBeUndefined();
  });
});

describe('formatSegmentDelay', () => {
  const timed = { p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 };

  it('says how much slower than in light traffic, with the ratio', () => {
    expect(formatSegmentDelay({ ...timed, free_flow_running_time_seconds: 35 })).toBe(
      '21s slower than in light traffic (1.6×)'
    );
  });

  it('formats a long delay in minutes', () => {
    expect(
      formatSegmentDelay({
        p50_running_speed_mph: 3,
        p50_running_time_seconds: 240,
        free_flow_running_time_seconds: 60,
      })
    ).toBe('3m 00s slower than in light traffic (4.0×)');
  });

  it('calls a delay within 5% or a second, or a faster run, as fast as in light traffic', () => {
    for (const free_flow_running_time_seconds of [55, 54, 60]) {
      expect(formatSegmentDelay({ ...timed, free_flow_running_time_seconds })).toBe(
        'About as fast as in light traffic'
      );
    }
  });

  it('is undefined without a free-flow time', () => {
    expect(formatSegmentDelay(timed)).toBeUndefined();
  });
});

describe('formatDelayRatio', () => {
  const timed = { p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 };

  it('is the running time over the light-traffic time, to one decimal', () => {
    expect(formatDelayRatio({ ...timed, free_flow_running_time_seconds: 35 })).toBe('1.6×');
    expect(formatDelayRatio({ ...timed, free_flow_running_time_seconds: 60 })).toBe('0.9×');
  });

  it('says there is no figure without a delay', () => {
    expect(formatDelayRatio(timed)).toBe('No figure');
    expect(
      formatDelayRatio({ p50_running_time_seconds: 6, free_flow_running_time_seconds: 3 })
    ).toBe('No figure');
  });
});

describe('formatDelaySeconds', () => {
  const timed = { p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 };

  it('is the time lost, for the row under the ratio', () => {
    expect(formatDelaySeconds({ ...timed, free_flow_running_time_seconds: 35 })).toBe('21s');
    expect(
      formatDelaySeconds({
        p50_running_speed_mph: 3,
        p50_running_time_seconds: 240,
        free_flow_running_time_seconds: 60,
      })
    ).toBe('3m 00s');
  });

  it('is undefined within 5% or a second of light traffic, or faster, and without a delay', () => {
    for (const free_flow_running_time_seconds of [55, 54, 60]) {
      expect(formatDelaySeconds({ ...timed, free_flow_running_time_seconds })).toBeUndefined();
    }
    expect(formatDelaySeconds(timed)).toBeUndefined();
  });
});

describe('segmentFreeFlowTime', () => {
  it('formats the light-traffic running time', () => {
    expect(
      segmentFreeFlowTime({
        p50_running_speed_mph: 9.5,
        p50_running_time_seconds: 120,
        free_flow_running_time_seconds: 95,
      })
    ).toBe('1m 35s');
  });

  it('is undefined where there is no delay figure', () => {
    expect(
      segmentFreeFlowTime({ p50_running_time_seconds: 6, free_flow_running_time_seconds: 3 })
    ).toBeUndefined();
    expect(
      segmentFreeFlowTime({ p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 })
    ).toBeUndefined();
  });
});

describe('segmentDelayColor', () => {
  const at = (ratio: number) => ({
    p50_running_speed_mph: 9.5,
    p50_running_time_seconds: ratio * 100,
    free_flow_running_time_seconds: 100,
  });
  const [[, lightTraffic], , [, middle], , [, worst]] = DELAY_COLOR_STOPS;

  it('reads the delay ramp at the stops, clamped at either end', () => {
    expect(segmentDelayColor(at(0.9))).toBe(lightTraffic);
    expect(segmentDelayColor(at(1))).toBe(lightTraffic);
    expect(segmentDelayColor(at(1.5))).toBe(middle);
    expect(segmentDelayColor(at(4))).toBe(worst);
  });

  it('mixes between stops, like the map', () => {
    // Between 1.25× (#74add1) and 1.5× (#fee090), as the map's linear interpolate would draw it.
    expect(segmentDelayColor(at(1.375))).toBe('#b9c7b1');
  });

  it('is grey without a delay figure', () => {
    expect(segmentDelayColor({ p50_running_speed_mph: 9.5, p50_running_time_seconds: 56 })).toBe(
      NO_SPEED_COLOR
    );
    expect(
      segmentDelayColor({ p50_running_time_seconds: 6, free_flow_running_time_seconds: 3 })
    ).toBe(NO_SPEED_COLOR);
  });
});

describe('noDelayReason', () => {
  it('gives the speed reason for a segment too short to time', () => {
    expect(noDelayReason({ segment_length_m: 100 })).toBe(
      'Stops 0.06 mi apart, too close together to time.'
    );
  });

  it('is too few light-traffic trips for a segment with a running speed', () => {
    expect(noDelayReason({ p50_running_speed_mph: 9.5, segment_length_m: 400 })).toBe(
      'Too few trips before 6 AM and after 10 PM to compare against.'
    );
  });
});

describe('stopDwellsByRoute', () => {
  const point = (
    route_id: string,
    median_dwell_seconds: number,
    n_dwells = 40
  ): BusDwellProperties => ({
    route_id,
    direction_id: 1,
    stop_id: '12345',
    stop_name: 'A',
    time_band: 'am_peak',
    n_dwells,
    median_dwell_seconds,
    p90_dwell_seconds: median_dwell_seconds * 3,
  });
  const routes = (dwells: StopDwell[]) =>
    dwells.map(({ route_id, median_dwell_seconds }) => [route_id, median_dwell_seconds]);

  it('lists routes in the order a rider would, by their names', () => {
    expect(
      routes(
        stopDwellsByRoute([point('751', 12), point('749', 14), point('10', 8)].map(dwellFromPoint))
      )
    ).toEqual([
      ['10', 8],
      ['751', 12],
      ['749', 14],
    ]);
  });

  it('takes the busier of two features for one route', () => {
    expect(
      routes(stopDwellsByRoute([point('1', 30, 5), point('1', 12, 80)].map(dwellFromPoint)))
    ).toEqual([['1', 12]]);
  });

  it('lists a point repeated across tiles once', () => {
    expect(routes(stopDwellsByRoute([point('1', 12), point('1', 12)].map(dwellFromPoint)))).toEqual(
      [['1', 12]]
    );
  });

  it('keeps a dwell point of zero, as layover is already left out of them', () => {
    expect(routes(stopDwellsByRoute([point('1', 0)].map(dwellFromPoint)))).toEqual([['1', 0]]);
  });

  it('carries the slowest tenth and the dwells counted', () => {
    expect(dwellFromPoint(point('1', 10, 25))).toEqual({
      route_id: '1',
      median_dwell_seconds: 10,
      p90_dwell_seconds: 30,
      n_trips: 25,
    });
  });

  describe("off an older archive's segments", () => {
    const segment = (
      route_id: string,
      median_dwell_seconds: number | undefined,
      n_traversals = 40,
      shared_routes?: string
    ): BusSpeedSegmentProperties => ({
      route_id,
      direction_id: 1,
      from_stop_id: '12345',
      from_stop_name: 'A',
      to_stop_name: 'B',
      time_band: 'am_peak',
      p50_speed_mph: 4.0,
      n_traversals,
      n_interpolated: 0,
      median_dwell_seconds,
      shared_routes,
    });
    const fromSegments = (segments: BusSpeedSegmentProperties[]) =>
      routes(stopDwellsByRoute(segments.map(dwellFromSegment)));

    it('takes the busiest branch of a route that splits at the stop', () => {
      expect(fromSegments([segment('1', 30, 5), segment('1', 12, 80)])).toEqual([['1', 12]]);
    });

    it('leaves out pooled features, whose routes are listed anyway', () => {
      expect(
        fromSegments([
          segment('749,751', 13, 80, '749,751'),
          segment('749', 14, 40, '749,751'),
          segment('751', 12, 40, '749,751'),
        ])
      ).toEqual([
        ['751', 12],
        ['749', 14],
      ]);
    });

    it('leaves out routes with nothing to show, zero included', () => {
      expect(fromSegments([segment('1', 0), segment('47', undefined)])).toEqual([]);
    });
  });
});

describe('isPooledSegment', () => {
  it('is the feature whose route_id is its shared_routes', () => {
    expect(isPooledSegment({ route_id: '749,751', shared_routes: '749,751' })).toBe(true);
    expect(isPooledSegment({ route_id: '749', shared_routes: '749,751' })).toBe(false);
    expect(isPooledSegment({ route_id: '749' })).toBe(false);
  });
});

describe('fromStopDwellSeconds', () => {
  const dwells = [
    { route_id: '749', median_dwell_seconds: 60, n_trips: 100 },
    { route_id: '751', median_dwell_seconds: 20, n_trips: 300 },
  ];

  it("takes a route's own dwell", () => {
    expect(fromStopDwellSeconds({ route_id: '749', shared_routes: '749,751' }, dwells)).toBe(60);
  });

  it("averages a pooled segment's routes by their trips, to 5 seconds", () => {
    expect(fromStopDwellSeconds({ route_id: '749,751', shared_routes: '749,751' }, dwells)).toBe(
      30
    );
  });

  it('is undefined with no dwell at the stop, or none above zero', () => {
    expect(fromStopDwellSeconds({ route_id: '1' }, dwells)).toBeUndefined();
    expect(fromStopDwellSeconds({ route_id: '1' })).toBeUndefined();
    expect(
      fromStopDwellSeconds({ route_id: '1' }, [
        { route_id: '1', median_dwell_seconds: 0, n_trips: 40 },
      ])
    ).toBeUndefined();
  });
});

const routeTotals = (
  route: string,
  overrides: Partial<BusSpeedLeaderboardEntry> = {}
): BusSpeedLeaderboardEntry => ({
  route,
  miles_covered: 100,
  total_time: 36000,
  count: 50,
  n_traversals: 1000,
  total_dwell: 9000,
  n_dwell_stops: 300,
  n_days: 1,
  ...overrides,
});

describe('groupLeaderboardByBusRoute dwell', () => {
  it('pools dwell across the routes behind a label, and keeps their shared days', () => {
    // 749 and 751 are SL5 and SL4, shown together as SL4/SL5.
    const [group] = groupLeaderboardByBusRoute(
      [
        routeTotals('749', { total_dwell: 30000, n_dwell_stops: 1000, n_days: 7 }),
        routeTotals('751', { total_dwell: 90000, n_dwell_stops: 2000, n_days: 6 }),
      ],
      '2026-11-04'
    );

    expect(group.route).toBe('SL4/SL5');
    expect([group.total_dwell, group.n_dwell_stops, group.n_days]).toEqual([120000, 3000, 7]);
    // Weighted by stops, not the 37.5s mean of the two routes' averages.
    expect(DWELL.detail?.(group)).toBe('40s per stop');
  });

  it('reads leaderboards computed without dwell as having none', () => {
    const [group] = groupLeaderboardByBusRoute(
      [routeTotals('1', { total_dwell: undefined, n_dwell_stops: undefined, n_days: undefined })],
      '2026-11-04'
    );

    expect([group.total_dwell, group.n_dwell_stops, group.n_days]).toEqual([0, 0, 0]);
  });
});

describe('time at stops ranking', () => {
  const grouped = (entries: BusSpeedLeaderboardEntry[]) =>
    groupLeaderboardByBusRoute(entries, '2026-11-04');

  it('ranks the largest share of time at stops first, with the average stop beside it', () => {
    const ranked = rankLeaderboard(
      grouped([
        // 30s a stop, 25% of the time.
        routeTotals('1', { total_dwell: 9000, n_dwell_stops: 300, total_time: 36000 }),
        // 40s a stop, 20% of the time: stops far apart.
        routeTotals('2', { total_dwell: 8000, n_dwell_stops: 200, total_time: 40000 }),
        // 20s a stop, 50% of the time: stops close together.
        routeTotals('3', { total_dwell: 10000, n_dwell_stops: 500, total_time: 20000 }),
      ]),
      DWELL
    );

    expect(ranked.map((row) => row.route)).toEqual(['3', '1', '2']);
    expect(ranked.map((row) => DWELL.format(row.value))).toEqual(['50%', '25%', '20%']);
    expect(ranked.map((row) => row.detail)).toEqual([
      '20s per stop',
      '30s per stop',
      '40s per stop',
    ]);
  });

  it('leaves out routes serving too few stops a day', () => {
    const ranked = rankLeaderboard(
      grouped([
        routeTotals('1', { total_dwell: 6000, n_dwell_stops: 300, total_time: 30000 }),
        // 150 stops a day over a week: too few, however long its stops are.
        routeTotals('55', { total_dwell: 60000, n_dwell_stops: 1050, n_days: 7, total_time: 1e5 }),
        // 1,400 stops in a week is 200 a day: just enough.
        routeTotals('66', { total_dwell: 42000, n_dwell_stops: 1400, n_days: 7 }),
      ]),
      DWELL
    );

    expect(ranked.map((row) => row.route)).toEqual(['66', '1']);
  });

  it('ranks nothing from a leaderboard computed without dwell', () => {
    const ranked = rankLeaderboard(
      grouped([
        routeTotals('1', { total_dwell: undefined, n_dwell_stops: undefined, n_days: undefined }),
      ]),
      DWELL
    );

    expect(ranked).toEqual([]);
  });
});

const DATE = '2026-10-31';

const route = (
  id: string,
  mph: number,
  fleet: Pick<BusSpeedLeaderboardEntry, 'fleet_trips' | 'pct_battery_trips'> = {}
): BusSpeedLeaderboardEntry => ({
  route: id,
  miles_covered: mph,
  total_time: 3600,
  count: 10,
  n_traversals: 10,
  ...fleet,
});

describe('groupLeaderboardByBusRoute fleet', () => {
  it('pools SL4 and SL5 into one row, weighting battery share by fleet trips', () => {
    const [row] = groupLeaderboardByBusRoute(
      [
        route('751', 10, { fleet_trips: 300, pct_battery_trips: 40 }),
        route('749', 20, { fleet_trips: 100, pct_battery_trips: 0 }),
      ],
      DATE
    );
    expect(row.route).toBe(getBusRouteGroup('751', DATE));
    expect(row.route).toBe(getBusRouteGroup('749', DATE));
    expect(row.miles_covered).toBe(30);
    expect(row.total_time).toBe(7200);
    expect(row.fleet_trips).toBe(400);
    expect(row.pct_battery_trips).toBe(30);
  });

  it('leaves out routes without fleet data when pooling', () => {
    const [row] = groupLeaderboardByBusRoute(
      [route('751', 10, { fleet_trips: 200, pct_battery_trips: 25 }), route('749', 20)],
      DATE
    );
    expect(row.fleet_trips).toBe(200);
    expect(row.pct_battery_trips).toBe(25);
  });

  it('has no fleet fields when no route has fleet data', () => {
    const [row] = groupLeaderboardByBusRoute([route('71', 10)], DATE);
    expect(row).not.toHaveProperty('fleet_trips');
    expect(row).not.toHaveProperty('pct_battery_trips');
  });
});

describe('rankLeaderboard', () => {
  const grouped = groupLeaderboardByBusRoute(
    [
      route('1', 12, { fleet_trips: 100, pct_battery_trips: 0 }),
      route('71', 9, { fleet_trips: 100, pct_battery_trips: 43.1 }),
      route('73', 8, { fleet_trips: 100, pct_battery_trips: 39.5 }),
      route('66', 7),
    ],
    DATE
  );

  it('ranks by speed, slowest first', () => {
    expect(rankLeaderboard(grouped, SPEED).map((row) => row.route)).toEqual([
      '66',
      '73',
      '71',
      '1',
    ]);
  });

  it('ranks by battery share, highest first, listing only routes with battery trips', () => {
    const ranked = rankLeaderboard(grouped, BATTERY);
    expect(ranked.map((row) => row.route)).toEqual(['71', '73']);
    expect(BATTERY.format(ranked[0].value)).toBe('43%');
  });
});

describe('system-wide figure', () => {
  const entries = [
    route('1', 12, { fleet_trips: 100, pct_battery_trips: 0 }),
    route('71', 9, { fleet_trips: 300, pct_battery_trips: 40 }),
    // SL4 and SL5, under one label.
    route('751', 6),
    route('749', 9),
  ];
  const grouped = groupLeaderboardByBusRoute(entries, DATE);

  it('pools every route, weighting each by its time, not the mean of their figures', () => {
    const pooled = poolSystemWide(entries, grouped, DATE);
    // 36 miles over 4 hours.
    expect(systemWideFigure(pooled, SPEED)?.value).toBe(9);
    // Battery share weighted by fleet trips: 120 of 400.
    expect(systemWideFigure(pooled, BATTERY)?.value).toBe(30);
  });

  it('pools only the routes the list shows', () => {
    const shown = grouped.filter((row) => row.route !== '1');
    expect(systemWideFigure(poolSystemWide(entries, shown, DATE), SPEED)?.value).toBe(8);
  });

  it('includes the raw routes behind a label', () => {
    const shown = grouped.filter((row) => row.route === getBusRouteGroup('751', DATE));
    expect(poolSystemWide(entries, shown, DATE).miles_covered).toBe(15);
  });

  it("has no figure where the metric doesn't", () => {
    const pooled = poolSystemWide([route('1', 12)], grouped, DATE);
    expect(systemWideFigure(pooled, BATTERY)).toBeUndefined();
  });
});

describe('leaderboard bars', () => {
  const ranked = (...values: number[]) =>
    values.map((value, index) => ({ route: String(index), value, isFrequentRoute: false }));

  it('scales to the largest figure shown, system figure included', () => {
    expect(leaderboardScale(ranked(4, 8), 10)).toEqual({ max: 10, system: 10 });
    expect(leaderboardScale(ranked(4, 12), 10)).toEqual({ max: 12, system: 10 });
    expect(leaderboardScale(ranked(4, 12), undefined)).toEqual({ max: 12, system: undefined });
  });

  it('has no scale when nothing is above zero', () => {
    expect(leaderboardScale(ranked(0, 0), 0)).toBeUndefined();
  });

  it('marks the routes ahead of the system figure, whichever end the list starts from', () => {
    // Slowest first: slower than the system is ahead.
    expect(ranksAheadOfSystem(7, 10, SPEED)).toBe(true);
    expect(ranksAheadOfSystem(12, 10, SPEED)).toBe(false);
    // Most dropped first: more than the system is ahead.
    expect(ranksAheadOfSystem(2, 1, DROPPED)).toBe(true);
    expect(ranksAheadOfSystem(1, 1, DROPPED)).toBe(false);
    expect(ranksAheadOfSystem(2, undefined, DROPPED)).toBe(false);
  });
});

describe('headway rankings', () => {
  const headwayRoute = (
    id: string,
    mph: number,
    headways?: [number, number, number, number, number]
  ): BusSpeedLeaderboardEntry => ({
    route: id,
    miles_covered: mph,
    total_time: 3600,
    count: 1,
    n_traversals: 1,
    ...(headways && {
      headways_under_50: headways[0],
      headways_50_75: headways[1],
      headways_75_125: headways[2],
      headways_125_150: headways[3],
      headways_over_150: headways[4],
    }),
  });

  const HEADWAY_DATE = '2026-11-02';

  it('pools headway counts from only the frequent routes in a group', () => {
    // 116 is a Frequent Bus Route; 114 and 117 aren't. They shared a label until 2024-12-15.
    const [group] = groupLeaderboardByBusRoute(
      [
        headwayRoute('114', 8, [50, 0, 0, 0, 50]),
        headwayRoute('116', 9, [1, 1, 6, 1, 1]),
        headwayRoute('117', 10),
      ],
      '2024-12-01'
    );

    expect(group.route).toBe('114/116/117');
    expect(group.isFrequentRoute).toBe(true);
    expect(group.headways_under_50).toBe(1);
    expect(group.headways_75_125).toBe(6);
    expect(group.miles_covered).toBe(27);
  });

  it('adds up every frequent route in a group', () => {
    const [group] = groupLeaderboardByBusRoute(
      [headwayRoute('749', 8, [2, 0, 4, 0, 4]), headwayRoute('751', 9, [3, 0, 1, 0, 1])],
      HEADWAY_DATE
    );

    expect(group.route).toBe('SL4/SL5');
    expect(group.headways_under_50).toBe(5);
    expect(group.headways_75_125).toBe(5);
  });

  const grouped = () =>
    groupLeaderboardByBusRoute(
      [
        headwayRoute('1', 6, [1, 0, 8, 0, 1]), // 10% bunched, 80% within
        headwayRoute('28', 7, [3, 0, 5, 0, 2]), // 30% bunched, 50% within
        headwayRoute('39', 9, [2, 0, 2, 0, 6]), // 20% bunched, 20% within
        headwayRoute('7', 5, [9, 0, 0, 0, 1]), // not frequent
        headwayRoute('57', 8), // frequent, but no headways counted
      ],
      HEADWAY_DATE
    );

  it('ranks frequent routes with headways, most bunched first', () => {
    const ranked = rankLeaderboard(grouped(), BUNCHED);

    expect(ranked.map((row) => row.route)).toEqual(['28', '39', '1']);
    expect(BUNCHED.format(ranked[0].value)).toBe('30% bunched');
  });

  it('ranks frequent routes with headways, least reliable first', () => {
    const ranked = rankLeaderboard(grouped(), RELIABILITY);

    expect(ranked.map((row) => row.route)).toEqual(['39', '28', '1']);
    expect(RELIABILITY.format(ranked[2].value)).toBe('80% on time');
  });

  it('still ranks every route by speed', () => {
    expect(rankLeaderboard(grouped(), SPEED).map((row) => row.route)).toEqual([
      '7',
      '1',
      '28',
      '57',
      '39',
    ]);
  });
});

describe('dropped-trip rankings', () => {
  const droppedRoute = (
    id: string,
    trips?: [scheduled: number, dropped: number]
  ): BusSpeedLeaderboardEntry => ({
    route: id,
    miles_covered: 10,
    total_time: 3600,
    count: 1,
    n_traversals: 1,
    ...(trips && {
      scheduled_trips: trips[0],
      unobserved_trips: trips[1],
    }),
  });

  const DROPPED_DATE = '2026-10-31';

  it('pools trip counts across the routes behind a label', () => {
    const [group] = groupLeaderboardByBusRoute(
      [droppedRoute('749', [3000, 30]), droppedRoute('751', [5000, 10])],
      DROPPED_DATE
    );

    expect(group.route).toBe('SL4/SL5');
    expect([group.scheduled_trips, group.unobserved_trips]).toEqual([8000, 40]);
    // 40 of 8,000 trips, not the 0.6% mean of the two routes' rates.
    expect(DROPPED.value(group)).toBe(0.5);
  });

  it('has no trip counts when no route in a label has them', () => {
    const [group] = groupLeaderboardByBusRoute([droppedRoute('1')], DROPPED_DATE);
    expect(group).not.toHaveProperty('scheduled_trips');
    expect(DROPPED.value(group)).toBeUndefined();
  });

  const grouped = () =>
    groupLeaderboardByBusRoute(
      [
        droppedRoute('1', [6000, 60]), // 1.0%
        droppedRoute('28', [6000, 120]), // 2.0%
        droppedRoute('39', [6000, 0]), // none dropped
        droppedRoute('217', [MIN_SCHEDULED_TRIPS - 1, 4]), // 0.8%, on too few trips
        droppedRoute('713', [1900, 300]), // 15.8%; shown as 712/713
        droppedRoute('57'), // no trip counts
      ],
      DROPPED_DATE
    );

  it('ranks the most dropped first, leaving out routes with too few trips or none counted', () => {
    expect(rankLeaderboard(grouped(), DROPPED).map((row) => row.route)).toEqual([
      '712/713',
      '28',
      '1',
      '39',
    ]);
  });

  it('shows the trips behind each rate', () => {
    const [first] = rankLeaderboard(grouped(), DROPPED);
    expect(first.detail).toBe('300 of 1,900 trips');
    expect(rankLeaderboard(grouped(), SPEED)[0].detail).toBeUndefined();
  });

  it("doesn't round a few dropped trips down to 0%", () => {
    expect(DROPPED.format(0.03)).toBe('<0.1%');
    expect(DROPPED.format(0)).toBe('0.0%');
    expect(DROPPED.format(2.29)).toBe('2.3%');
  });

  it('ranks whole months only', () => {
    expect(DROPPED.monthlyOnly).toBe(true);
    expect(LEADERBOARD_METRICS.filter((metric) => metric.monthlyOnly)).toEqual([DROPPED]);
  });
});

describe('period dates', () => {
  it('finds the ISO week and month around a date', () => {
    expect(periodStart('2026-11-05', 'weekly')).toBe('2026-11-02');
    expect(periodEnd('2026-11-05', 'weekly')).toBe('2026-11-08');
    expect(periodStart('2026-11-05', 'monthly')).toBe('2026-11-01');
    expect(periodEnd('2026-02-10', 'monthly')).toBe('2026-02-28');
    expect(periodStart('2026-11-05', 'daily')).toBe('2026-11-05');
  });

  it('steps by a period, keeping the day of the month where it can', () => {
    expect(stepPeriod('2026-01-31', 'monthly', 1)).toBe('2026-02-28');
    expect(stepPeriod('2026-03-01', 'daily', -1)).toBe('2026-02-28');
    expect(stepPeriod('2026-11-05', 'weekly', -1)).toBe('2026-10-29');
  });

  it('only steps to a period with a day inside the bounds', () => {
    const [min, max] = ['2025-12-24', '2026-11-13'];
    expect(canStepPeriod('2026-11-05', 'monthly', 1, min, max)).toBe(false);
    expect(canStepPeriod('2026-11-05', 'weekly', 1, min, max)).toBe(true);
    expect(canStepPeriod('2026-11-13', 'daily', 1, min, max)).toBe(false);
    // December 2025 holds the first day of data, so it's reachable from January.
    expect(canStepPeriod('2026-01-15', 'monthly', -1, min, max)).toBe(true);
    expect(canStepPeriod('2025-12-30', 'monthly', -1, min, max)).toBe(false);
  });

  it('clamps to the bounds', () => {
    expect(clampDate('2025-12-01', '2025-12-24', '2026-11-13')).toBe('2025-12-24');
    expect(clampDate('2026-12-01', '2025-12-24', '2026-11-13')).toBe('2026-11-13');
    expect(clampDate('2026-06-01', '2025-12-24', '2026-11-13')).toBe('2026-06-01');
  });

  it('names the span shown', () => {
    expect(periodLabel('2026-11-05', 'daily')).toBe('Thu, Nov 5, 2026');
    expect(periodLabel('2026-11-05', 'weekly')).toBe('Nov 2 – 8, 2026');
    expect(periodLabel('2026-10-29', 'weekly')).toBe('Oct 26 – Nov 1, 2026');
    expect(periodLabel('2025-12-30', 'weekly')).toBe('Dec 29, 2025 – Jan 4, 2026');
    expect(periodLabel('2026-11-05', 'monthly')).toBe('November 2026');
    expect(periodLabel(undefined, 'monthly')).toBeUndefined();
  });

  describe('isPeriodInProgress', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 10, 14, 12));
    });
    afterEach(() => vi.useRealTimers());

    it('is true for the current week and month only', () => {
      expect(isPeriodInProgress('2026-11-10', 'weekly')).toBe(true);
      expect(isPeriodInProgress('2026-11-05', 'weekly')).toBe(false);
      expect(isPeriodInProgress('2026-11-05', 'monthly')).toBe(true);
      expect(isPeriodInProgress('2026-10-05', 'monthly')).toBe(false);
      expect(isPeriodInProgress('2026-11-13', 'daily')).toBe(false);
    });
  });

  describe('inProgressThrough', () => {
    it('names the newest published day, not yesterday', () => {
      // At 00:20 on Nov 20, Nov 19's files aren't out yet, so the newest is Nov 18 (#1614).
      expect(inProgressThrough('2026-11-20', 'monthly', '2026-11-18')).toBe('2026-11-18');
      expect(inProgressThrough('2026-11-18', 'weekly', '2026-11-18')).toBe('2026-11-18');
      expect(inProgressThrough('2026-11-20', 'monthly', '2026-11-19')).toBe('2026-11-19');
    });

    it('still names it for a period that ended yesterday, until its last day is out', () => {
      // Monday Nov 23 before Sunday's files are out: the week of Nov 16 stops at Saturday.
      expect(inProgressThrough('2026-11-22', 'weekly', '2026-11-21')).toBe('2026-11-21');
      // Dec 1 before Nov 30's files are out.
      expect(inProgressThrough('2026-11-29', 'monthly', '2026-11-29')).toBe('2026-11-29');
    });

    it('is undefined once the period is fully published', () => {
      expect(inProgressThrough('2026-11-22', 'weekly', '2026-11-22')).toBeUndefined();
      expect(inProgressThrough('2026-11-29', 'monthly', '2026-11-30')).toBeUndefined();
      expect(inProgressThrough('2026-10-05', 'monthly', '2026-11-18')).toBeUndefined();
    });

    it('is undefined for a day, or before the latest date is known', () => {
      expect(inProgressThrough('2026-11-18', 'daily', '2026-11-18')).toBeUndefined();
      expect(inProgressThrough('2026-11-20', 'monthly', undefined)).toBeUndefined();
      expect(inProgressThrough(undefined, 'monthly', '2026-11-18')).toBeUndefined();
    });

    it('is undefined while none of the period is published yet', () => {
      expect(inProgressThrough('2026-12-01', 'monthly', '2026-11-29')).toBeUndefined();
      expect(inProgressThrough('2026-11-30', 'weekly', '2026-11-29')).toBeUndefined();
    });
  });
});

describe('directionAndDaysLabel', () => {
  it('names the day type for a week or month', () => {
    expect(directionAndDaysLabel('2026-11-04', 'weekly', 'business_day', 'outbound')).toBe(
      'Outbound · Weekdays'
    );
    expect(directionAndDaysLabel('2026-11-04', 'monthly', 'weekend_or_holiday', 'inbound')).toBe(
      'Inbound · Weekends and holidays'
    );
  });

  it('names the day itself for a single day, whatever the day type', () => {
    expect(directionAndDaysLabel('2026-11-04', 'daily', 'weekend_or_holiday', 'inbound')).toBe(
      'Inbound · Wednesday'
    );
  });

  it('leaves out the day with no date picked', () => {
    expect(directionAndDaysLabel(undefined, 'daily', 'business_day', 'inbound')).toBe('Inbound');
  });
});
