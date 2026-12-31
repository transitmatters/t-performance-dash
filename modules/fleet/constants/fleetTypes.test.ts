import { describe, expect, it } from 'vitest';
import {
  FLEET_TYPES,
  getCarTypes,
  getFleetModeMetrics,
  getFleetTypeForCar,
  hasFleetMetric,
  hasFleetMix,
} from './fleetTypes';

const redTypes = FLEET_TYPES['line-red']!;

describe('getFleetTypeForCar', () => {
  it('includes both ends of a number range', () => {
    expect(getFleetTypeForCar(redTypes, 1500)?.key).toBe('red1');
    expect(getFleetTypeForCar(redTypes, 1651)?.key).toBe('red1');
    expect(getFleetTypeForCar(redTypes, 1900)?.key).toBe('red4');
  });

  it('leaves car numbers between ranges unmatched', () => {
    expect(getFleetTypeForCar(redTypes, 1652)).toBeUndefined();
  });

  it('never matches types without number ranges', () => {
    expect(getFleetTypeForCar(FLEET_TYPES['line-bus']!, 1500)).toBeUndefined();
  });
});

describe('FLEET_TYPES', () => {
  it.each(Object.entries(FLEET_TYPES))('%s has ordered, non-overlapping ranges', (_, types) => {
    const ranges = types.flatMap((type) => type.ranges ?? []).toSorted((a, b) => a[0] - b[0]);
    const bounds = ranges.flat();
    expect(bounds).toEqual(bounds.toSorted((a, b) => a - b));
    expect(new Set(bounds).size).toBe(bounds.length);
  });
});

describe('getCarTypes', () => {
  it('returns types only for lines whose cars are told apart by number', () => {
    expect(getCarTypes('line-red')).toEqual(redTypes);
    expect(getCarTypes('line-bus')).toBeUndefined();
    expect(getCarTypes('line-blue')).toBeUndefined();
    expect(getCarTypes(undefined)).toBeUndefined();
  });
});

describe('getFleetModeMetrics', () => {
  it("reads each mode's own fields", () => {
    const fields = (line: Parameters<typeof getFleetModeMetrics>[0]) => {
      const { share, age } = getFleetModeMetrics(line);
      return [share?.field, age.field];
    };
    expect(fields('line-red')).toEqual(['pct_new_trips', 'avg_car_age']);
    expect(fields('line-bus')).toEqual(['pct_battery_trips', 'avg_bus_age']);
    // Commuter Rail has no share metric
    expect(fields('line-commuter-rail')).toEqual([undefined, 'avg_cab_car_age']);
  });
});

describe('fleet data checks', () => {
  const date = '2026-11-03';

  it('counts zero as data, but not null or missing values', () => {
    expect(hasFleetMetric({ date, pct_new_trips: 0 }, 'pct_new_trips')).toBe(true);
    expect(hasFleetMetric({ date, pct_new_trips: null }, 'pct_new_trips')).toBe(false);
    expect(hasFleetMetric({ date }, 'pct_new_trips')).toBe(false);
  });

  it("needs a mix value for at least one of the line's own types", () => {
    expect(hasFleetMix({ date, fleet_mix_red1: 0 }, redTypes)).toBe(true);
    expect(hasFleetMix({ date, fleet_mix_type7: 40 }, redTypes)).toBe(false);
    expect(hasFleetMix({ date }, redTypes)).toBe(false);
  });
});
