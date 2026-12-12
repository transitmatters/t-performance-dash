import { EmbedMessage } from '../../common/components/embed/EmbedMessage';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import type { ReliabilityEmbedChart } from '../../common/constants/staticRoutes';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import { useLinePage } from '../../common/hooks/usePageParams';
import type { Line } from '../../common/types/lines';
import { BusTripsDroppedGraph, useBusTripPeriods } from './BusTripsDropped';
import { CancelledTrainsGraph, CommuterRailOnTimeGraph } from './CommuterRailReliability';
import { BunchingAndGapsLines } from './charts/BunchingAndGapsLines';
import { ExcessTimeBars } from './charts/ExcessTimeBars';
import { OnTimeBars } from './charts/OnTimeBars';
import { RidersPeakGraph, RidersWithinGraph, useExcessTripTimeRows } from './ExcessTripTime';
import { useHeadwayRows } from './HeadwayReliability';
import { RideMissedGraph, RideOnTimeGraph, RideTripsGraph } from './TheRideReliability';
import type { ExcessTripTimeLine } from './excessTripTimeUtils';
import { hasExcessTripTime } from './excessTripTimeUtils';
import { commuterRailTripPeriods } from './tripsDropped';
import type { ReliabilityChartProps } from './utils';
import { useReliability } from './useReliability';

const HeadwayEmbedChart = ({
  chart,
  data,
  line,
  ...props
}: ReliabilityChartProps & {
  chart: 'on-time' | 'bunching';
  data: ReliabilityEntry[];
  line: Line;
}) => {
  const rows = useHeadwayRows(data, line);
  return chart === 'on-time' ? (
    <OnTimeBars rows={rows} {...props} />
  ) : (
    <BunchingAndGapsLines rows={rows} {...props} />
  );
};

const ExcessTripTimeEmbedChart = ({
  chart,
  line,
  ...props
}: ReliabilityChartProps & {
  chart: 'excess-riders' | 'excess-peak' | 'excess-time';
  line: ExcessTripTimeLine;
}) => {
  const { ett, rows } = useExcessTripTimeRows(line, props.agg, props.startDate, props.endDate);
  if (!ett.data) return <ChartPlaceHolder query={ett} />;
  const chartProps = { line, rows, ...props };
  switch (chart) {
    case 'excess-riders':
      return <RidersWithinGraph {...chartProps} />;
    case 'excess-peak':
      return <RidersPeakGraph {...chartProps} />;
    case 'excess-time':
      return <ExcessTimeBars {...chartProps} />;
  }
  return undefined;
};

const BusTripsDroppedEmbedChart = ({
  route,
  ...props
}: ReliabilityChartProps & { route: string }) => {
  const { tripMetrics, periods } = useBusTripPeriods(
    route,
    props.agg,
    props.startDate,
    props.endDate
  );
  if (!tripMetrics.data) return <ChartPlaceHolder query={tripMetrics} />;
  return <BusTripsDroppedGraph periods={periods} {...props} />;
};

const isExcessChart = (
  chart: ReliabilityEmbedChart
): chart is 'excess-riders' | 'excess-peak' | 'excess-time' =>
  chart === 'excess-riders' || chart === 'excess-peak' || chart === 'excess-time';

interface ReliabilityEmbedBodyProps {
  chart: ReliabilityEmbedChart;
  startDate: string;
  endDate: string;
}

/** The chart an embed shows, drawn from the same data and components as the Reliability page. */
export const ReliabilityEmbedBody = ({ chart, startDate, endDate }: ReliabilityEmbedBodyProps) => {
  const { tab } = useLinePage();
  const { line, isBus, isRide, busRouteIds, agg, reliability } = useReliability(
    startDate,
    endDate,
    // Excess trip time and bus dropped trips come from their own endpoints
    !isExcessChart(chart) && !(chart === 'dropped' && tab === 'Bus')
  );

  if (isBus && !busRouteIds) return <EmbedMessage>No bus route chosen</EmbedMessage>;
  const props = { agg, startDate, endDate, fill: true };
  if (isExcessChart(chart)) {
    return hasExcessTripTime(line) ? (
      <ExcessTripTimeEmbedChart chart={chart} line={line} {...props} />
    ) : undefined;
  }
  if (isBus && chart === 'dropped') {
    return <BusTripsDroppedEmbedChart route={busRouteIds} {...props} />;
  }
  const { data } = reliability;
  if (!data) return <ChartPlaceHolder query={reliability} />;
  if (isRide) {
    if (chart === 'on-time') return <RideOnTimeGraph data={data} {...props} />;
    if (chart === 'trips') return <RideTripsGraph data={data} {...props} />;
    if (chart === 'missed') return <RideMissedGraph data={data} {...props} />;
    return undefined;
  }
  if (line === 'line-commuter-rail') {
    if (chart === 'on-time') return <CommuterRailOnTimeGraph data={data} {...props} />;
    if (chart === 'dropped') {
      return <CancelledTrainsGraph periods={commuterRailTripPeriods(data)} {...props} />;
    }
    return undefined;
  }
  if (line && (chart === 'on-time' || chart === 'bunching')) {
    return <HeadwayEmbedChart chart={chart} data={data} line={line} {...props} />;
  }
  return undefined;
};
