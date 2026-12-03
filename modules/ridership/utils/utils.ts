import dayjs from 'dayjs';
import type { RidershipCount } from '../../../common/types/dataPoints';
import { PRETTY_DATE_FORMAT } from '../../../common/constants/dates';
import type { SeasonalMaximum } from '../../../common/utils/seasonalRidership';
import { halvesDetail, statDelta } from '../../../common/utils/statDelta';

const mean = (values: number[]) =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : NaN;

const halves = <T>(values: T[]): [T[], T[]] => {
  const mid = Math.floor(values.length / 2);
  return [values.slice(0, mid), values.slice(mid)];
};

/**
 * Headline KPIs for the Ridership page's summary cards, derived entirely from data already fetched
 * for the chart (no extra requests). The average's change compares the leading and trailing halves
 * of the selected range — a "trending up/down over this window" signal, not a fresh query.
 *
 * The percentage compares the newest week with the most riders in the same week of past years when
 * `seasonalMaximumFor` has it (see `seasonalPeak`), and with the all-time `peakRidership` otherwise.
 * It's NaN without either, as for a line whose baseline is held back.
 */
export const getRidershipStats = (
  ridership: RidershipCount[],
  peakRidership: number | undefined,
  seasonalMaximumFor?: (date: string) => SeasonalMaximum | undefined
) => {
  const withCounts = ridership.filter((point) => point.count !== null);
  const counts = withCounts.map((point) => point.count);
  const [c1, c2] = halves(counts);
  const peak = ridership.reduce(
    (max, datapoint) => (datapoint.count > max.count ? datapoint : max),
    ridership[0]
  );
  // The newest week can have no count yet; the chart leaves it out, so this does too.
  const latest = withCounts[withCounts.length - 1];
  const seasonalPeak = latest && seasonalMaximumFor?.(latest.date);
  const maximum = seasonalPeak?.value ?? peakRidership;
  const percentage = latest && maximum ? latest.count / maximum : NaN;
  return {
    average: mean(counts),
    averageBefore: mean(c1),
    averageAfter: mean(c2),
    percentage,
    seasonalPeak,
    peakCount: peak?.count,
    peakDate: peak?.date,
  };
};

const riders = (value: number) => Math.round(value).toLocaleString('en-us');

const pretty = (date: string) => dayjs(date).format(PRETTY_DATE_FORMAT);

/**
 * When a maximum for the time of year was set, to follow its season. A holiday season already says
 * "week" ("Thanksgiving week · Nov 25, 2019"), so only the others say "week of".
 */
export const seasonalPeakWhen = ({ weekOf, holiday }: SeasonalMaximum) =>
  holiday ? pretty(weekOf) : `week of ${pretty(weekOf)}`;

/** The weeks the all-time maximum averaged, e.g. "Oct 8 – Nov 4, 2018". */
export const baselineWindowSpan = ({ start, end }: { start: string; end: string }) =>
  dayjs(start).year() === dayjs(end).year()
    ? `${dayjs(start).format('MMM D')} – ${pretty(end)}`
    : `${pretty(start)} – ${pretty(end)}`;

/** Change badge for average weekday riders, second half of the range vs. the first. */
export const ridershipDelta = (before: number, after: number) =>
  statDelta({
    delta: after - before,
    negligible: 1,
    magnitude: `${after > before ? '+' : ''}${riders(after - before)}`,
    words: ['up', 'down'],
    detail: halvesDetail(before, after, riders),
  });

export const getOutOfServiceMessage = (
  startDate: string,
  endDate: string,
  serviceStart: string | undefined,
  serviceEnd: string | undefined
) => {
  if (serviceEnd && !dayjs(serviceEnd).isAfter(startDate)) {
    return `Service ended ${dayjs(serviceEnd).format(PRETTY_DATE_FORMAT)}.`;
  }
  if (serviceStart && !dayjs(serviceStart).isBefore(endDate)) {
    return `Service began ${dayjs(serviceStart).format(PRETTY_DATE_FORMAT)}.`;
  }
  return undefined;
};
