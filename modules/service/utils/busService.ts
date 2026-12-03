import type { BusTripCounts, ScheduledService } from '../../../common/types/dataPoints';
import type { TripTotals } from '../../../common/utils/busTripCounts';
import { sumTrips } from '../../../common/utils/busTripCounts';
import type { AggType } from '../../speed/constants/speeds';
import { getPeriodKey, halves, mean } from './utils';

/** A chart point's period, for labels like "Peak week". */
export const PERIOD_NOUNS = { daily: 'day', weekly: 'week', monthly: 'month' } as const;

/** The first day LAMP bus data, and so trips run, is counted for. */
export const BUS_TRIP_COUNTS_START_DATE = '2025-12-24';

type DatedCounts = BusTripCounts & { date: string };

/** One point on a bus route's Service page: a day, or the typical day of a week or month. */
export interface BusServicePeriod {
  /** The day, or the first day of the week or month */
  date: string;
  /** Trips scheduled that day, or on the period's median day, both directions together */
  scheduled: number;
  /**
   * Trips that ran (est.): `scheduled` less the share of the period's trips LAMP saw no bus on.
   * NaN where there are no trip counts, before they start or in a gap.
   */
  run: number;
  /** The period's trip counts, all of its days together, or null where there are none */
  trips: TripTotals | null;
}

const deliveredShare = ({ scheduled, dropped }: TripTotals) => 1 - dropped / scheduled;

/**
 * Scheduled trips per day from the GTFS schedule, which goes back years, matched by period to the
 * LAMP trip counts, which start on BUS_TRIP_COUNTS_START_DATE. The two agree on what was scheduled
 * (route 1 and 28 match trip for trip), so the share of trips dropped carries over to the schedule.
 * For a week or month, that applies the period's pooled share to its median day.
 */
export const getBusServicePeriods = (
  scheduledService: Pick<ScheduledService, 'counts'>,
  tripCounts: DatedCounts[],
  agg: AggType
): BusServicePeriod[] => {
  const tripsByPeriod = new Map(
    tripCounts
      .filter((row) => row.scheduled_trips)
      .map((row) => [getPeriodKey(row.date, agg), sumTrips([row])])
  );
  return scheduledService.counts.map(({ date, count }) => {
    const period = getPeriodKey(date, agg);
    const trips = tripsByPeriod.get(period) ?? null;
    return {
      // Scheduled months are dated by their last day; the charts date every period by its first.
      date: agg === 'monthly' ? `${period}-01` : date,
      scheduled: count,
      run: trips ? count * deliveredShare(trips) : Number.NaN,
      trips,
    };
  });
};

const pooledShare = (periods: BusServicePeriod[]) => {
  const totals = periods.reduce(
    (sum, { trips }) => ({
      scheduled: sum.scheduled + (trips?.scheduled ?? 0),
      dropped: sum.dropped + (trips?.dropped ?? 0),
      waived: sum.waived + (trips?.waived ?? 0),
    }),
    { scheduled: 0, dropped: 0, waived: 0 }
  );
  return { totals, share: totals.scheduled ? deliveredShare(totals) : Number.NaN };
};

/**
 * The summary cards' figures. Changes compare the first and second half of the selected dates, as
 * on the rail Service page. Service delivered is pooled over the trips, as on the route Overview
 * and Reliability pages, so a quiet Sunday counts for less than a weekday.
 */
export const getBusServiceStats = (periods: BusServicePeriod[]) => {
  const scheduled = periods.map((period) => period.scheduled).filter(Number.isFinite);
  const [scheduledBefore, scheduledAfter] = halves(scheduled).map(mean);
  const counted = periods.filter((period) => period.trips);
  const [countedBefore, countedAfter] = halves(counted).map((half) => pooledShare(half).share);
  const { totals, share } = pooledShare(counted);
  const peak = periods.reduce<BusServicePeriod | undefined>(
    (max, period) => (!max || period.scheduled > max.scheduled ? period : max),
    undefined
  );

  return {
    avgScheduled: mean(scheduled),
    scheduledBefore,
    scheduledAfter,
    /** NaN when no period in the range has trip counts */
    delivered: share,
    deliveredBefore: countedBefore,
    deliveredAfter: countedAfter,
    totals,
    peakScheduled: peak?.scheduled,
  };
};
