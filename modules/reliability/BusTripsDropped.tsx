import { useMemo } from 'react';
import { useBusTripMetrics } from '../../common/api/hooks/busTripMetrics';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { TrackingGapNotice } from '../../common/components/notices/TrackingGapNotice';
import { Widget } from '../../common/components/widgets';
import { mayIncludeTrackingGaps } from '../../common/utils/busTripCounts';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { TripsDroppedGraph } from './charts/TripsDroppedGraph';
import { periodName } from './charts/timeAxis';
import { busTripPeriods, totalTrips } from './tripsDropped';

interface BusTripsDroppedProps {
  /** The route's GTFS ids, comma-separated, summed server-side for grouped routes */
  route: string;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

/** A bus route's dropped trips: scheduled trips LAMP never saw a bus on. */
export const BusTripsDropped = ({ route, agg, startDate, endDate }: BusTripsDroppedProps) => {
  const tripMetrics = useBusTripMetrics(
    { route, agg, start_date: startDate, end_date: endDate },
    Boolean(route && startDate && endDate)
  );
  const periods = useMemo(() => busTripPeriods(tripMetrics.data ?? []), [tripMetrics.data]);
  const totals = totalTrips(periods);

  if (!startDate || !endDate) return null;

  return (
    <Widget
      title={
        <TitleWithInfo
          title="Trips dropped"
          info="A scheduled trip counts as dropped when the MBTA's tracking data (LAMP) recorded none of its stops. A bus that ran with its tracking off looks the same, so this is an estimate and can run a little high. It's the same measure as the home page's Trips dropped column and the Rankings page."
        />
      }
      subtitle={
        totals.share == null
          ? `Share of scheduled trips with no bus seen, per ${periodName(agg)}`
          : `${formatPercent(totals.share)} of ${totals.scheduled.toLocaleString()} scheduled trips in these dates (est.)`
      }
      ready={[tripMetrics]}
    >
      <div className="flex flex-col gap-y-4">
        <TripsDroppedGraph
          periods={periods}
          line="line-bus"
          agg={agg}
          startDate={startDate}
          endDate={endDate}
          noun="trips"
          verb="dropped"
          datasetName="bus-trips-dropped"
        />
        {mayIncludeTrackingGaps(totals) && (
          <TrackingGapNotice dropped={totals.dropped} waived={totals.waived} />
        )}
      </div>
    </Widget>
  );
};
