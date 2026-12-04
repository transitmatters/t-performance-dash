import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { RidershipCount } from '../types/dataPoints';
import { getSeason, getSeasonalMaximum, getSeasonalMaximums } from './seasonalRidership';

const counts = (points: [string, number][]): RidershipCount[] =>
  points.map(([date, count]) => ({ date, count }));

describe('getSeason', () => {
  // West of UTC, where `new Date('2019-12-23')` is still the 22nd, a Sunday.
  beforeAll(() => vi.stubEnv('TZ', 'America/New_York'));
  afterAll(() => vi.unstubAllEnvs());

  it('matches Thanksgiving week across years, though its ISO week moves', () => {
    expect(getSeason('2018-11-19')).toEqual({
      key: 'Thanksgiving',
      week: 'week-47',
      holiday: 'Thanksgiving',
      weekYear: 2018,
      holidayYear: 2018,
    });
    expect(getSeason('2019-11-25')).toEqual({
      key: 'Thanksgiving',
      week: 'week-48',
      holiday: 'Thanksgiving',
      weekYear: 2019,
      holidayYear: 2019,
    });
    // The week after Thanksgiving 2018 has the ISO week Thanksgiving 2019 fell in
    expect(getSeason('2018-11-26')).toEqual({ key: 'week-48', week: 'week-48', weekYear: 2018 });
  });

  it("gives a week straddling New Year's the right years", () => {
    // Monday, December 30, 2019: ISO week 1 of 2020, and New Year's Day 2020
    expect(getSeason('2019-12-30')).toMatchObject({ weekYear: 2020, holidayYear: 2020 });
    // New Year's Day 2022 was observed Friday, December 31, 2021, in 2021's last ISO week
    expect(getSeason('2021-12-27')).toMatchObject({ weekYear: 2021, holidayYear: 2022 });
    // Christmas 2022 was observed Monday the 26th, in a week that ends on New Year's Day
    expect(getSeason('2022-12-26')).toMatchObject({ weekYear: 2022, holidayYear: 2022 });
  });

  it('uses the observed date of weekend holidays', () => {
    // Christmas 2021 was a Saturday, observed Friday the 24th
    expect(getSeason('2021-12-20').key).toBe('Christmas');
    // Christmas 2022 was a Sunday, observed Monday the 26th
    expect(getSeason('2022-12-19').key).toBe('week-51');
    expect(getSeason('2022-12-26').key).toBe('Christmas');
    // New Year's Day 2022 was a Saturday, observed Friday, December 31
    expect(getSeason('2021-12-27').key).toBe("New Year's");
  });

  it('reads the week of a mid-week date', () => {
    expect(getSeason('2019-11-27').key).toBe('Thanksgiving');
    expect(getSeason('2019-12-18').key).toBe('week-51');
  });

  it('numbers ordinary weeks by ISO week', () => {
    expect(getSeason('2020-01-13').key).toBe('week-3');
    expect(getSeason('2019-12-30').key).toBe("New Year's");
    expect(getSeason('2024-12-30').key).toBe("New Year's");
    expect(getSeason('2025-01-06').key).toBe('week-2');
  });

  it('reads dates as calendar days, not local midnight', () => {
    expect(getSeason('2019-12-23').key).toBe('Christmas');
    expect(getSeason('2019-12-16').key).toBe('week-51');
  });
});

describe('getSeasonalMaximums', () => {
  it('keeps the most riders in each season', () => {
    const maximums = getSeasonalMaximums(
      counts([
        ['2018-11-19', 190_000], // Thanksgiving 2018
        ['2018-11-26', 203_000],
        ['2019-11-18', 195_000],
        ['2019-11-25', 157_000], // Thanksgiving 2019
        ['2019-12-23', 105_000], // Christmas 2019
        ['2018-12-24', 100_000], // Christmas 2018
      ]),
      '2023-11-09'
    );
    expect(maximums.get('Thanksgiving')?.value).toBe(190_000);
    expect(maximums.get('week-48')?.value).toBe(203_000);
    expect(maximums.get('week-47')?.value).toBe(195_000);
    expect(maximums.get('Christmas')?.value).toBe(105_000);
  });

  it('keeps the Monday of the week that set each maximum', () => {
    const maximums = getSeasonalMaximums(
      counts([
        ['2018-11-19', 190_000], // Thanksgiving 2018
        ['2019-11-25', 157_000], // Thanksgiving 2019
        ['2019-03-06', 20_000], // A mid-week record stands in for its week, but the week is still the Monday's
        ['2020-03-02', 20_000], // Ties go to the earlier year
      ]),
      '2023-11-09'
    );
    expect(maximums.get('Thanksgiving')).toEqual({
      value: 190_000,
      weekOf: '2018-11-19',
      year: 2018,
    });
    expect(maximums.get('week-10')).toEqual({ value: 20_000, weekOf: '2019-03-04', year: 2019 });
  });

  it("dates a New Year's week by the holiday's year, and its ISO week by the week's", () => {
    const maximums = getSeasonalMaximums(
      counts([['2021-12-27', 150_000]]), // New Year's Day 2022, observed Friday, December 31
      '2023-11-09'
    );
    expect(maximums.get("New Year's")?.year).toBe(2022);
    expect(maximums.get('week-52')?.year).toBe(2021);
  });

  it('lets an ordinary week borrow holiday weeks with its ISO week number', () => {
    const maximums = getSeasonalMaximums(
      counts([
        ['2018-09-03', 202_356], // Labor Day 2018, week 36
        ['2019-09-02', 195_698], // Labor Day 2019, week 36
        ['2020-08-31', 42_198], // The only ordinary week 36: the 2020 lockdown
      ]),
      '2023-11-09'
    );
    // Labor Day 2026 is the 7th, so the week of August 31 is an ordinary week 36
    expect(getSeasonalMaximum(maximums, '2026-08-31')?.value).toBe(202_356);
    expect(getSeasonalMaximum(maximums, '2026-09-07')).toEqual({
      value: 202_356,
      weekOf: '2018-09-03',
      year: 2018,
      season: 'Labor Day week',
      holiday: 'Labor Day',
    });
  });

  it('only uses weeks that ended by the cutoff, like the published baseline', () => {
    const maximums = getSeasonalMaximums(
      counts([
        ['2022-11-07', 100_000], // Veterans Day 2022
        ['2023-11-06', 900_000], // Veterans Day 2023, but the week ends the 12th, after the cutoff
        ['2023-10-30', 120_000],
      ]),
      '2023-11-09'
    );
    expect(maximums.get('Veterans Day')?.value).toBe(100_000);
    expect(maximums.get('week-44')?.value).toBe(120_000);
  });

  it("prefers a week's Monday record to stray mid-week ones, as data-ingestion does", () => {
    const maximums = getSeasonalMaximums(
      counts([
        ['2019-03-04', 10_000],
        ['2019-03-06', 20_000],
        ['2019-03-13', 8_000],
        ['2019-03-14', 12_000],
      ]),
      '2023-11-09'
    );
    expect(maximums.get('week-10')?.value).toBe(10_000);
    expect(maximums.get('week-11')?.value).toBe(10_000);
  });

  it('skips missing and zero weeks', () => {
    // As the API sends it; the type says a count is always there.
    const missing: RidershipCount = JSON.parse('{ "date": "2019-03-04", "count": null }');
    const maximums = getSeasonalMaximums([missing, ...counts([['2018-03-05', 0]])], '2023-11-09');
    expect(maximums.size).toBe(0);
  });
});

describe('getSeasonalMaximum', () => {
  const maximums = new Map([
    ['Christmas', { value: 105_674, weekOf: '2018-12-24', year: 2018 }],
    ['week-44', { value: 213_703, weekOf: '2018-10-29', year: 2018 }],
  ]);

  it('looks up the season of any date, names a holiday week, and says when the maximum was', () => {
    expect(getSeasonalMaximum(maximums, '2025-12-22')).toEqual({
      value: 105_674,
      weekOf: '2018-12-24',
      year: 2018,
      season: 'Christmas week',
      holiday: 'Christmas',
    });
    expect(getSeasonalMaximum(maximums, '2026-10-26')).toEqual({
      value: 213_703,
      weekOf: '2018-10-29',
      year: 2018,
      season: 'this time of year',
    });
  });

  it('has nothing for a season without history', () => {
    expect(getSeasonalMaximum(maximums, '2026-07-06')).toBeUndefined();
  });
});
