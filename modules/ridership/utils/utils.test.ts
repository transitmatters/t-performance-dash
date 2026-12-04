import { describe, expect, it } from 'vitest';

import type { RidershipCount } from '../../../common/types/dataPoints';
import {
  baselineWindowSpan,
  baselineWindowYears,
  flatMaximumLegend,
  getRidershipStats,
  maximumRow,
  maximumShareLabel,
  seasonalPeakWhen,
} from './utils';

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
      year: 2018,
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

const thanksgiving2018 = {
  value: 162_985,
  weekOf: '2018-11-19',
  year: 2018,
  season: 'Thanksgiving week',
  holiday: 'Thanksgiving',
};
const week47of2019 = {
  value: 195_289,
  weekOf: '2019-11-18',
  year: 2019,
  season: 'this time of year',
};
const fall2018 = { start: '2018-10-08', end: '2018-11-04' };

describe('seasonalPeakWhen', () => {
  it('names a holiday week for its holiday and year, not its Monday', () => {
    expect(seasonalPeakWhen(thanksgiving2018)).toBe('Thanksgiving week 2018');
  });

  it('dates any other week by its Monday', () => {
    expect(seasonalPeakWhen(week47of2019)).toBe('Week of Nov 18, 2019');
  });
});

describe('maximumShareLabel', () => {
  it("names the maximum's year, and the holiday for a holiday week", () => {
    expect(maximumShareLabel(thanksgiving2018, fall2018)).toBe(
      'Of the maximum for Thanksgiving 2018'
    );
    expect(maximumShareLabel(week47of2019, fall2018)).toBe("Of this week's maximum in 2019");
  });

  it("gives the flat maximum's year, when it has one year", () => {
    expect(maximumShareLabel(undefined, fall2018)).toBe('Of the 2018 maximum');
    expect(maximumShareLabel(undefined, { start: '2019-12-16', end: '2020-01-12' })).toBe(
      'Of historical maximum'
    );
    expect(maximumShareLabel(undefined, undefined)).toBe('Of historical maximum');
  });
});

describe('flatMaximumLegend', () => {
  it('gives the value and its year, short enough for a phone', () => {
    expect(flatMaximumLegend(211_886, fall2018)).toBe('Historical maximum (211,886 in 2018)');
    expect(flatMaximumLegend(213_703, undefined)).toBe('Historical maximum (213,703)');
  });
});

describe('maximumRow', () => {
  it('says when the maximum for the time of year was, and how many', () => {
    expect(maximumRow(thanksgiving2018, 211_886, fall2018)).toEqual({
      label: 'Thanksgiving week 2018',
      value: '162,985',
    });
  });

  it('calls the flat maximum the average it is', () => {
    expect(maximumRow(undefined, 211_886, fall2018)).toEqual({
      label: 'Average of Oct 8 – Nov 4, 2018',
      value: '211,886',
    });
    expect(maximumRow(undefined, 213_703, undefined)).toEqual({
      label: 'Maximum',
      value: '213,703',
    });
  });
});

describe('baselineWindowYears', () => {
  it('gives one year, or both when the weeks span New Year', () => {
    expect(baselineWindowYears(fall2018)).toBe('2018');
    expect(baselineWindowYears({ start: '2019-12-16', end: '2020-01-12' })).toBe('2019–20');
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
