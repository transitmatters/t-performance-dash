import { useMemo } from 'react';
import { useBusTripMetrics } from '../../common/api/hooks/busTripMetrics';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { TrackingGapNotice } from '../../common/components/notices/TrackingGapNotice';
import { Widget } from '../../common/components/widgets';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import { mayIncludeTrackingGaps } from '../../common/utils/busTripCounts';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { TripsDroppedGraph } from './charts/TripsDroppedGraph';
import { busTripPeriods, totalTrips } from './tripsDropped';
import { formatCount } from './utils';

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
    <>
      {totals.share != null && (
        <StatCardGrid>
          <StatCard
            label="Trips dropped (est.)"
            value={formatPercent(totals.share)}
            unit={`${formatCount(totals.dropped)} of ${formatCount(totals.scheduled)} trips`}
          />
        </StatCardGrid>
      )}
      <Widget
        title={
          <TitleWithInfo
            title="Share of scheduled trips dropped"
            info="A scheduled trip counts as dropped when the MBTA's tracking data (LAMP) recorded none of its stops. A bus that ran with its tracking off looks the same, so this is an estimate and can run a little high. It's the same measure as the home page's Trips dropped column and the Rankings page."
          />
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
    </>
  );
};
