import { describe, expect, it } from 'vitest';
import type { FleetMetrics } from '../../../common/types/dataPoints';
import { FLEET_TYPES, getFleetModeMetrics } from '../constants/fleetTypes';
import { getFleetStats } from './fleetStats';

const orange = getFleetModeMetrics('line-orange');
const orangeTypes = FLEET_TYPES['line-orange'];
const day = (dayOfMonth: number, metrics: Omit<FleetMetrics, 'date'>): FleetMetrics => ({
  date: `2026-11-0${dayOfMonth}`,
  ...metrics,
});

describe('getFleetStats', () => {
  it('averages the range and compares its two halves', () => {
    const { share, age } = getFleetStats(
      [
        day(1, { pct_new_trips: 40, avg_car_age: 20 }),
        day(2, { pct_new_trips: 60, avg_car_age: 18 }),
        day(3, { pct_new_trips: 80, avg_car_age: 12 }),
        day(4, { pct_new_trips: 100, avg_car_age: 10 }),
      ],
      orange.share,
      orange.age,
      orangeTypes
    );
    expect(share).toEqual({ value: 70, before: 50, after: 90, delta: 40 });
    expect(age).toEqual({ value: 15, before: 19, after: 11, delta: -8 });
  });

  it('skips days without a value instead of counting them as zero', () => {
    const { age } = getFleetStats(
      [
        day(1, { avg_car_age: 10 }),
        day(2, { avg_car_age: null }),
        day(3, {}),
        day(4, { avg_car_age: 20 }),
      ],
      orange.share,
      orange.age,
      orangeTypes
    );
    expect(age).toEqual({ value: 15, before: 10, after: 20, delta: 10 });
  });

  it('picks the most common type and the newest one', () => {
    const { mostCommon, newestType } = getFleetStats(
      [day(1, { fleet_mix_orange12: 70, fleet_mix_orange14: 30 })],
      orange.share,
      orange.age,
      orangeTypes
    );
    expect(mostCommon?.type.key).toBe('orange12');
    expect(mostCommon?.value).toBe(70);
    expect(newestType?.type.key).toBe('orange14');
    expect(newestType?.value).toBe(30);
  });

  it('has no most common type without mix data, and no share where the mode has none', () => {
    const commuterRail = getFleetModeMetrics('line-commuter-rail');
    const stats = getFleetStats([], commuterRail.share, commuterRail.age, undefined);
    expect(stats.share).toBeUndefined();
    expect(stats.mostCommon).toBeUndefined();
    expect(stats.newestType).toBeUndefined();
    expect(stats.age.value).toBeNaN();
  });
});
