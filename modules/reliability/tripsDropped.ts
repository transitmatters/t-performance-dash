import type { BusTripCounts, ReliabilityEntry } from '../../common/types/dataPoints';
import { percent } from './utils';

/**
 * One period's scheduled trips and the ones that didn't run: buses LAMP never saw, or trains the
 * MBTA cancelled. `scheduled` is 0 where nothing was counted, which reads as a gap, not 0% dropped.
 * These are the counts the home page's Dropped trips column uses (data-ingestion
 * `chalicelib/overview/dropped.py`).
 */
export interface TripPeriod {
  date: string;
  scheduled: number;
  dropped: number;
  /** Bus only: the dropped trips that have an MBTA waiver */
  waived?: number;
}

export const busTripPeriods = (rows: (BusTripCounts & { date: string })[]): TripPeriod[] =>
  rows.map((row) => ({
    date: row.date,
    scheduled: row.scheduled_trips ?? 0,
    dropped: row.unobserved_trips ?? 0,
    waived: row.unobserved_waived_trips ?? 0,
  }));

/** The MBTA counts cancelled trains in `otpDenominator`, so it's every scheduled train. */
export const commuterRailTripPeriods = (entries: ReliabilityEntry[]): TripPeriod[] =>
  entries.map((entry) => ({
    date: entry.date,
    scheduled: entry.otpDenominator ?? 0,
    dropped: entry.cancelled ?? 0,
  }));

/** Percent dropped, or undefined when no trips were scheduled. */
export const droppedPercent = ({ scheduled, dropped }: Pick<TripPeriod, 'scheduled' | 'dropped'>) =>
  percent(dropped, scheduled);

/**
 * Every period added up. The share is pooled over the trips, not averaged over periods, as on the
 * home page, so a quiet week counts for less than a busy one.
 */
export const totalTrips = (periods: TripPeriod[]) => {
  const totals = periods
    .filter((period) => period.scheduled > 0)
    .reduce(
      (sum, period) => ({
        scheduled: sum.scheduled + period.scheduled,
        dropped: sum.dropped + period.dropped,
        waived: sum.waived + (period.waived ?? 0),
      }),
      { scheduled: 0, dropped: 0, waived: 0 }
    );
  return { ...totals, share: droppedPercent(totals) };
};
