import { describe, expect, it } from 'vitest';
import { getHourlyTickValues } from './time';

describe('getHourlyTickValues', () => {
  it('labels noon and midnight correctly', () => {
    expect(getHourlyTickValues(6)).toEqual(['12 AM', '6 AM', '12 PM', '6 PM']);
  });

  it('gives every hour of the day its own label', () => {
    const labels = getHourlyTickValues(1);
    expect(labels).toHaveLength(24);
    expect(new Set(labels).size).toBe(24);
  });

  it('shifts the ticks by the offset, within the start and end', () => {
    expect(getHourlyTickValues(6, 5, 24, 5)).toEqual(['5 AM', '11 AM', '5 PM', '11 PM']);
  });
});
