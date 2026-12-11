import type { BusTripCounts } from '../types/dataPoints';

/**
 * A bus route's service, from LAMP's trip counts: every scheduled trip, and the ones with no
 * observed stop. A trip with no observed stop is our estimate of a dropped trip, though a bus that
 * ran with its tracking off looks the same. The counts start 2025-12-24.
 */
export interface TripTotals {
  scheduled: number;
  dropped: number;
}

export const sumTrips = (rows: BusTripCounts[]): TripTotals =>
  rows.reduce(
    (totals, row) => ({
      scheduled: totals.scheduled + (row.scheduled_trips ?? 0),
      dropped: totals.dropped + (row.unobserved_trips ?? 0),
    }),
    { scheduled: 0, dropped: 0 }
  );
