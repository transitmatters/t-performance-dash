import dayjs from 'dayjs';
import type { RidershipCount } from '../../../common/types/dataPoints';
import { PRETTY_DATE_FORMAT } from '../../../common/constants/dates';
import type { BaselineWindow } from '../../../common/types/baselines';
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
 * When a maximum for the time of year was set. A holiday's maximum is named for the holiday and its
 * year, since readers know its date: dating Thanksgiving 2018 by its Monday, Nov 19, reads as wrong.
 */
export const seasonalPeakWhen = ({ weekOf, year, holiday }: SeasonalMaximum) =>
  holiday ? `${holiday} week ${year}` : `Week of ${pretty(weekOf)}`;

/** The weeks the all-time maximum averaged, e.g. "Oct 8 – Nov 4, 2018". */
export const baselineWindowSpan = ({ start, end }: BaselineWindow) =>
  dayjs(start).year() === dayjs(end).year()
    ? `${dayjs(start).format('MMM D')} – ${pretty(end)}`
    : `${pretty(start)} – ${pretty(end)}`;

/** The year of those weeks, or years when they span New Year's, e.g. "2018" or "2019–20". */
export const baselineWindowYears = ({ start, end }: BaselineWindow) => {
  const [from, to] = [dayjs(start).year(), dayjs(end).year()];
  return from === to ? `${from}` : `${from}–${String(to).slice(2)}`;
};

/**
 * The stat card's label for the newest week's share of its maximum. It names the maximum's year,
 * the one fact a reader can't infer: the time of year is the newest week's own.
 *
 * Each label was checked against the undated one it replaced at every width from 320 to 1500px,
 * and never takes more lines, so the row of cards doesn't grow. Fewer characters isn't enough:
 * "Of the 2018 Thanksgiving maximum" breaks into three lines where "Of the maximum for Thanksgiving
 * week" took two. So the holiday label swaps "week" for the year, and a maximum averaged across
 * New Year's ("2019–20", which no ridership series has) keeps the undated label.
 */
export const maximumShareLabel = (
  seasonalPeak: SeasonalMaximum | undefined,
  window: BaselineWindow | undefined
) => {
  if (seasonalPeak?.holiday)
    return `Of the maximum for ${seasonalPeak.holiday} ${seasonalPeak.year}`;
  if (seasonalPeak) return `Of this week's maximum in ${seasonalPeak.year}`;
  if (window && dayjs(window.start).year() === dayjs(window.end).year()) {
    return `Of the ${dayjs(window.end).year()} maximum`;
  }
  return 'Of historical maximum';
};

/**
 * The legend entry for the flat all-time maximum. Chart.js won't wrap one entry, so it stays short
 * enough for a phone; the hover card gives the exact weeks.
 */
export const flatMaximumLegend = (peak: number, window: BaselineWindow | undefined) =>
  `Historical maximum (${riders(peak)}${window ? ` in ${baselineWindowYears(window)}` : ''})`;

/**
 * The hover card's row for the maximum a week is measured against: when it was, and how many. The
 * flat maximum is an average of its best weeks, so it says so.
 */
export const maximumRow = (
  seasonalPeak: SeasonalMaximum | undefined,
  flatPeak: number,
  window: BaselineWindow | undefined
) => ({
  label: seasonalPeak
    ? seasonalPeakWhen(seasonalPeak)
    : window
      ? `Average of ${baselineWindowSpan(window)}`
      : 'Maximum',
  value: riders(seasonalPeak?.value ?? flatPeak),
});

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
