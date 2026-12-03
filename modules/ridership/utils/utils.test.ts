import { describe, expect, it } from 'vitest';

import type { RidershipCount } from '../../../common/types/dataPoints';
import { baselineWindowSpan, getRidershipStats, seasonalPeakWhen } from './utils';

describe('getRidershipStats', () => {
  it('reads the share of the historical maximum from the newest week with a count', () => {
    // A week without a count, as the API sends it; the type says a count is always there.
    const uncounted: RidershipCount = JSON.parse('{ "date": "2026-11-02", "count": null }');
    const ridership: RidershipCount[] = [
      { date: '2026-10-19', count: 400 },
      { date: '2026-10-26', count: 500 },
      uncounted,
    ];
    expect(getRidershipStats(ridership, 1000).percentage).toBe(0.5);
  });

  it('compares the newest week with the same week of past years when it can', () => {
    const ridership: RidershipCount[] = [
      { date: '2025-12-15', count: 106_107 },
      { date: '2025-12-22', count: 64_879 },
    ];
    const christmas = {
      value: 105_674,
      weekOf: '2018-12-24',
      season: 'Christmas week',
      holiday: 'Christmas',
    };
    const stats = getRidershipStats(ridership, 211_886, (date) =>
      date === '2025-12-22' ? christmas : undefined
    );
    expect(stats.percentage).toBeCloseTo(0.614, 3);
    expect(stats.seasonalPeak).toBe(christmas);
  });

  it('falls back to the all-time maximum for a week without seasonal history', () => {
    const ridership: RidershipCount[] = [{ date: '2026-07-06', count: 105_943 }];
    const stats = getRidershipStats(ridership, 211_886, () => undefined);
    expect(stats.percentage).toBe(0.5);
    expect(stats.seasonalPeak).toBeUndefined();
  });

  it('has no share without a maximum, as for a held-back baseline', () => {
    const ridership: RidershipCount[] = [{ date: '2026-05-25', count: 4_000 }];
    expect(getRidershipStats(ridership, undefined).percentage).toBeNaN();
  });
});

describe('seasonalPeakWhen', () => {
  it("dates a holiday week by its Monday, since the season already says it's a week", () => {
    expect(
      seasonalPeakWhen({
        value: 157_513,
        weekOf: '2019-11-25',
        season: 'Thanksgiving week',
        holiday: 'Thanksgiving',
      })
    ).toBe('Nov 25, 2019');
  });

  it('says "week of" for any other time of year', () => {
    expect(
      seasonalPeakWhen({ value: 195_289, weekOf: '2019-11-18', season: 'this time of year' })
    ).toBe('week of Nov 18, 2019');
  });
});

describe('baselineWindowSpan', () => {
  it('gives the year once for weeks within one year', () => {
    expect(baselineWindowSpan({ start: '2018-10-08', end: '2018-11-04' })).toBe(
      'Oct 8 – Nov 4, 2018'
    );
  });

  it('gives both years for weeks across New Year', () => {
    expect(baselineWindowSpan({ start: '2019-12-16', end: '2020-01-12' })).toBe(
      'Dec 16, 2019 – Jan 12, 2020'
    );
  });
});
