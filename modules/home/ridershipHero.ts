import dayjs from 'dayjs';
import type { RidershipCount } from '../../common/types/dataPoints';

// The hero: average weekday riders across the system, this year against the same weeks a year
// earlier.

/**
 * Every subway line plus every bus route. Commuter Rail and ferry counts arrive months late, and
 * summing them in would make the latest weeks look like a collapse.
 */
export const SYSTEM_RIDERSHIP_LINES = [
  'line-Red',
  'line-Orange',
  'line-Blue',
  'line-Green',
  'line-bus',
] as const;

const WEEKS_SHOWN = 52;
/** The headline compares this many recent weeks, so one holiday or storm doesn't swing it. */
export const RECENT_WEEKS = 4;

export interface RidershipWeek {
  /** The Monday the week starts on. */
  date: string;
  riders: number;
  /** The same week a year earlier: 52 weeks back, so weekdays and most holidays line up. */
  lastYear: number;
}

export interface RidershipSummary {
  weeks: RidershipWeek[];
  /** Average weekday riders over the last `RECENT_WEEKS` weeks. */
  recent: number;
  /** The same weeks a year earlier. */
  lastYear: number;
  /** `recent` against `lastYear`, as a fraction (0.07 = 7% more riders). */
  change: number;
}

/** Each week's total across the lines, for the weeks every line has reported. */
const weeklyTotals = (series: RidershipCount[][]) => {
  const totals = new Map<string, { riders: number; lines: number }>();
  for (const line of series) {
    for (const { date, count } of line) {
      const total = totals.get(date) ?? { riders: 0, lines: 0 };
      totals.set(date, { riders: total.riders + count, lines: total.lines + 1 });
    }
  }
  return new Map(
    [...totals]
      .filter(([, total]) => total.lines === series.length)
      .map(([date, total]) => [date, total.riders])
  );
};

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The last year of weeks against the year before, or nothing if a line hasn't loaded. */
export const summarizeRidership = (
  series: (RidershipCount[] | undefined)[]
): RidershipSummary | undefined => {
  const loaded = series.filter((line): line is RidershipCount[] => Boolean(line?.length));
  if (loaded.length < series.length) return undefined;
  const totals = weeklyTotals(loaded);
  const weeks = [...totals.keys()]
    .toSorted()
    .slice(-WEEKS_SHOWN)
    .flatMap((date) => {
      const lastYear = totals.get(dayjs(date).subtract(52, 'week').format('YYYY-MM-DD'));
      return lastYear ? [{ date, riders: totals.get(date) ?? 0, lastYear }] : [];
    });
  if (weeks.length < RECENT_WEEKS) return undefined;
  const recentWeeks = weeks.slice(-RECENT_WEEKS);
  const recent = average(recentWeeks.map((week) => week.riders));
  const lastYear = average(recentWeeks.map((week) => week.lastYear));
  return { weeks, recent, lastYear, change: recent / lastYear - 1 };
};

export type RidershipTrend = 'up' | 'down' | 'flat';

/** Flat when the change rounds to 0%, so the headline never reads "+0% more people". */
export const trendOf = (change: number): RidershipTrend => {
  const rounded = Math.round(change * 100);
  return rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
};

/** "690,000", rounded to the thousand: the weekly counts aren't precise past that. */
export const ridersText = (riders: number) =>
  (Math.round(riders / 1000) * 1000).toLocaleString('en-US');
