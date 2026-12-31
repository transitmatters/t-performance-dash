import { describe, expect, it } from 'vitest';
import type { SpeedMapDay } from './types';
import {
  directionLabels,
  periodDays,
  quantile,
  segmentKey,
  summarizeSegments,
  timeBandOf,
} from './utils';

const HOUR = 3600;

const day = (
  date: string,
  dayType: SpeedMapDay['day_type'],
  trips: [number, number][]
): SpeedMapDay => ({
  line: 'Red',
  date,
  day_type: dayType,
  segments: [
    {
      from_station: 'place-alfcl',
      to_station: 'place-davis',
      direction_id: 0,
      departures: trips.map(([departed]) => departed),
      travel_times: trips.map(([, seconds]) => seconds),
    },
  ],
});

const ALEWIFE_DAVIS = segmentKey(0, 'place-alfcl', 'place-davis');

describe('periodDays', () => {
  it('lists the whole ISO week', () => {
    expect(periodDays('2026-12-02', 'weekly', '2026-12-31')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('stops at the latest day with data', () => {
    expect(periodDays('2026-12-02', 'weekly', '2026-12-01')).toEqual(['2026-11-30', '2026-12-01']);
  });

  it('is the day itself for a day', () => {
    expect(periodDays('2026-12-02', 'daily', '2026-12-31')).toEqual(['2026-12-02']);
  });
});

describe('timeBandOf', () => {
  it.each([
    [5 * HOUR, 'early_am'],
    [7 * HOUR, 'am_peak'],
    [12 * HOUR, 'midday'],
    [18 * HOUR, 'pm_peak'],
    [18.5 * HOUR, 'evening'],
    [22 * HOUR, 'late_night'],
    // After midnight, still the service day before
    [25 * HOUR, 'late_night'],
  ])('puts %i seconds in %s', (seconds, band) => {
    expect(timeBandOf(seconds)).toBe(band);
  });
});

describe('quantile', () => {
  it('interpolates between ranks', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([10], 0.25)).toBe(10);
  });
});

describe('summarizeSegments', () => {
  const week = [
    day('2026-12-01', 'business_day', [
      [8 * HOUR, 100],
      [12 * HOUR, 200],
    ]),
    day('2026-12-02', 'business_day', [[8 * HOUR, 120]]),
    day('2026-12-05', 'weekend_or_holiday', [[8 * HOUR, 500]]),
  ];

  it('pools a week’s days of the type picked into one median', () => {
    const speeds = summarizeSegments(week, {
      line: 'Red',
      period: 'weekly',
      dayType: 'business_day',
      timeBand: 'all_day',
    });
    const segment = speeds.get(ALEWIFE_DAVIS);
    expect(segment?.trips).toBe(3);
    expect(segment?.medianSeconds).toBe(120);
    expect(segment?.mph).toBeCloseTo((segment?.distanceMiles ?? 0) * 30);
  });

  it('keeps only trips leaving in the time band', () => {
    const speeds = summarizeSegments(
      [
        day('2026-12-01', 'business_day', [
          [8 * HOUR, 100],
          [8 * HOUR + 60, 110],
          [8 * HOUR + 120, 130],
          [12 * HOUR, 300],
        ]),
      ],
      { line: 'Red', period: 'daily', dayType: 'business_day', timeBand: 'am_peak' }
    );
    expect(speeds.get(ALEWIFE_DAVIS)?.medianSeconds).toBe(110);
  });

  it('leaves out a segment with too few trips', () => {
    const speeds = summarizeSegments(week, {
      line: 'Red',
      period: 'weekly',
      dayType: 'weekend_or_holiday',
      timeBand: 'all_day',
    });
    expect(speeds.has(ALEWIFE_DAVIS)).toBe(false);
  });

  it('counts a single day whatever its type', () => {
    const weekday = day('2026-12-01', 'business_day', [
      [8 * HOUR, 100],
      [9 * HOUR, 110],
      [10 * HOUR, 120],
    ]);
    const speeds = summarizeSegments([weekday], {
      line: 'Red',
      period: 'daily',
      dayType: 'weekend_or_holiday',
      timeBand: 'all_day',
    });
    expect(speeds.get(ALEWIFE_DAVIS)?.trips).toBe(3);
  });
});

describe('directionLabels', () => {
  it('names inbound (GTFS 1) the way each line does', () => {
    expect(directionLabels('Red')).toEqual({ inbound: 'Northbound', outbound: 'Southbound' });
    expect(directionLabels('Orange')).toEqual({ inbound: 'Northbound', outbound: 'Southbound' });
    expect(directionLabels('Blue')).toEqual({ inbound: 'Northbound', outbound: 'Southbound' });
    expect(directionLabels('Green')).toEqual({ inbound: 'Eastbound', outbound: 'Westbound' });
  });
});
