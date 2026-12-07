import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';

import { ridersText, summarizeRidership, trendOf } from './ridershipHero';

/** `count` weeks of Mondays from `start`, each with `riders(i)`. */
const weeks = (start: string, count: number, riders: (i: number) => number) =>
  Array.from({ length: count }, (_, i) => ({
    date: dayjs(start).add(i, 'week').format('YYYY-MM-DD'),
    count: riders(i),
  }));

describe('summarizeRidership', () => {
  it('sums the lines and compares the last 4 weeks with the same weeks a year earlier', () => {
    // Two years of weeks: 100 + 300 riders a week the first year, 110 + 320 the second.
    const subway = weeks('2024-11-18', 104, (i) => (i < 52 ? 100 : 110));
    const bus = weeks('2024-11-18', 104, (i) => (i < 52 ? 300 : 320));
    const summary = summarizeRidership([subway, bus]);
    expect(summary?.weeks).toHaveLength(52);
    expect(summary?.weeks.at(-1)).toEqual({ date: '2026-11-09', riders: 430, lastYear: 400 });
    expect(summary?.recent).toBe(430);
    expect(summary?.lastYear).toBe(400);
    expect(summary?.change).toBeCloseTo(0.075);
  });

  it('leaves out weeks a line has not reported yet', () => {
    const subway = weeks('2024-11-18', 104, () => 100);
    const bus = weeks('2024-11-18', 103, () => 300);
    expect(summarizeRidership([subway, bus])?.weeks.at(-1)?.date).toBe('2026-11-02');
  });

  it('skips a week with nothing to compare against', () => {
    const recent = weeks('2025-11-17', 52, () => 100);
    // Starts a week late, so the first recent week has nothing a year earlier.
    const yearBefore = weeks('2024-11-25', 51, () => 90);
    const summary = summarizeRidership([[...yearBefore, ...recent]]);
    expect(summary?.weeks).toHaveLength(51);
    expect(summary?.weeks[0].date).toBe('2025-11-24');
  });

  it('waits for every line', () => {
    expect(summarizeRidership([weeks('2024-11-18', 104, () => 100), undefined])).toBeUndefined();
    expect(summarizeRidership([weeks('2024-11-18', 104, () => 100), []])).toBeUndefined();
  });

  it('needs a year earlier to compare against', () => {
    expect(summarizeRidership([weeks('2025-11-17', 52, () => 100)])).toBeUndefined();
  });
});

describe('trendOf', () => {
  it('calls a change that rounds to 0% flat', () => {
    expect(trendOf(0.07)).toBe('up');
    expect(trendOf(-0.03)).toBe('down');
    expect(trendOf(0.004)).toBe('flat');
    expect(trendOf(-0.004)).toBe('flat');
  });
});

describe('ridersText', () => {
  it('rounds to the thousand', () => {
    expect(ridersText(690_246)).toBe('690,000');
    expect(ridersText(644_500)).toBe('645,000');
  });
});
