import type { BusRoute } from '../types/lines';

// Dashboard bus routes whose GTFS route IDs aren't just the route name split on '/'.
const BUS_ROUTE_GTFS_IDS: Partial<Record<BusRoute, string[]>> = {
  '34': ['34', '34E'],
  '57': ['57', '57A'],
  CT2: ['747'],
  'CT3/171': ['708', '171'],
  'SL1/SL2/SL3/SLW': ['741', '742', '743', '746'],
  'SL4/SL5': ['751', '749'],
};

/**
 * The `route_id` to pass to `/api/scheduledservice` for a bus route. Combined routes (e.g. 17/19)
 * are several GTFS routes, which the API sums when given a comma-separated list.
 */
export const getBusScheduledServiceRouteId = (busRoute: BusRoute): string => {
  const ids = BUS_ROUTE_GTFS_IDS[busRoute] ?? busRoute.replace(/-legacy$/, '').split('/');
  return ids.join(',');
};
