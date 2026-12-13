import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useReliabilityData } from '../../common/api/hooks/reliability';
import { getBusRouteDataIds } from '../../common/constants/lines';
import { useLinePage } from '../../common/hooks/usePageParams';
import { SUBWAY_LINES } from '../../common/types/lines';
import { getSpeedGraphConfig } from '../speed/constants/speeds';

// "commuter-rail" asks the API for every commuter rail route combined
const ALL_COMMUTER_RAIL = 'commuter-rail';

/**
 * The Reliability page's route and its reliability counts, shared by the page and its embeds. An
 * embed of a chart drawn from other data turns the fetch off.
 */
export const useReliability = (
  startDate: string | undefined,
  endDate: string | undefined,
  enabled = true
) => {
  const { line, crRoute, busRoute } = useLinePage();
  const isRide = line === 'line-RIDE';
  const isBus = line === 'line-bus';
  const isSubway = SUBWAY_LINES.includes(line);
  // Grouped labels (e.g. 114/116/117) are summed server-side across their route_ids
  const busRouteIds = isBus && busRoute ? getBusRouteDataIds(busRoute).join(',') : '';
  const routeId = isRide
    ? 'RIDE'
    : isSubway
      ? line
      : isBus
        ? busRouteIds
        : (crRoute ?? ALL_COMMUTER_RAIL);
  const { agg } = useMemo(
    () => getSpeedGraphConfig(dayjs(startDate), dayjs(endDate)),
    [startDate, endDate]
  );
  const reliability = useReliabilityData(
    {
      route_id: routeId,
      start_date: startDate,
      end_date: endDate,
      agg,
    },
    enabled
  );
  return { line, busRoute, busRouteIds, isRide, isBus, isSubway, agg, reliability };
};
