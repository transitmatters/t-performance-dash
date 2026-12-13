import { useMemo } from 'react';
import { useBusTripMetrics } from '../../common/api/hooks/busTripMetrics';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { Widget } from '../../common/components/widgets';
import type { AggType } from '../speed/constants/speeds';
import { TripsDroppedGraph } from './charts/TripsDroppedGraph';
import type { TripPeriod } from './tripsDropped';
import { busTripPeriods } from './tripsDropped';
import type { ReliabilityChartProps } from './utils';

interface BusTripsDroppedProps {
  /** The route's GTFS ids, comma-separated, summed server-side for grouped routes */
  route: string;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

/** A bus route's scheduled and dropped trips per period. */
export const useBusTripPeriods = (
  route: string,
  agg: AggType,
  startDate?: string,
  endDate?: string
) => {
  const tripMetrics = useBusTripMetrics(
    { route, agg, start_date: startDate, end_date: endDate },
    Boolean(route && startDate && endDate)
  );
  const periods = useMemo(() => busTripPeriods(tripMetrics.data ?? []), [tripMetrics.data]);
  return { tripMetrics, periods };
};

export const BusTripsDroppedGraph = (props: ReliabilityChartProps & { periods: TripPeriod[] }) => (
  <TripsDroppedGraph
    line="line-bus"
    noun="trips"
    verb="dropped"
    datasetName="bus-trips-dropped"
    {...props}
  />
);

/** A bus route's dropped trips: scheduled trips LAMP never saw a bus on. */
export const BusTripsDropped = ({ route, agg, startDate, endDate }: BusTripsDroppedProps) => {
  const { tripMetrics, periods } = useBusTripPeriods(route, agg, startDate, endDate);

  if (!startDate || !endDate) return null;

  return (
    <Widget
      title={
        <TitleWithInfo
          title="Dropped trips"
          info="A scheduled trip counts as dropped when the MBTA’s LAMP trip data recorded none of its stops. A bus that ran with its tracking off looks the same, so this is an estimate and can run a little high. It’s the same measure as the home page’s Dropped trips column and the Rankings page."
        />
      }
      ready={[tripMetrics]}
    >
      <div className="flex flex-col gap-y-4">
        <BusTripsDroppedGraph periods={periods} agg={agg} startDate={startDate} endDate={endDate} />
      </div>
    </Widget>
  );
};
