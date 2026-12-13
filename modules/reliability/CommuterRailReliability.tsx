import type { UseQueryResult } from '@tanstack/react-query';
import { Widget } from '../../common/components/widgets';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { ReliabilityGraph } from './charts/ReliabilityGraph';
import { TripsDroppedGraph } from './charts/TripsDroppedGraph';
import type { TripPeriod } from './tripsDropped';
import { commuterRailTripPeriods, totalTrips } from './tripsDropped';
import type { ReliabilityChartProps } from './utils';
import { formatCount, getCommuterRailStats, percent, toPoints } from './utils';

interface CommuterRailReliabilityProps {
  reliability: UseQueryResult<ReliabilityEntry[]>;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

export const CommuterRailOnTimeGraph = ({
  data,
  ...props
}: ReliabilityChartProps & { data: ReliabilityEntry[] }) => (
  <ReliabilityGraph
    datasetName="reliability-on-time-performance"
    embedChart="on-time"
    line="line-commuter-rail"
    data={[
      {
        label: 'All trains',
        data: toPoints(data, (e) => percent(e.otpNumerator, e.otpDenominator)),
      },
      {
        label: 'Peak',
        data: toPoints(data, (e) => percent(e.peak?.otpNumerator, e.peak?.otpDenominator)),
      },
      {
        label: 'Off-peak',
        data: toPoints(data, (e) => percent(e.offPeak?.otpNumerator, e.offPeak?.otpDenominator)),
      },
    ]}
    kind="percent"
    valueAxisLabel="On time"
    {...props}
  />
);

export const CancelledTrainsGraph = (props: ReliabilityChartProps & { periods: TripPeriod[] }) => (
  <TripsDroppedGraph
    line="line-commuter-rail"
    noun="trains"
    verb="cancelled"
    datasetName="cr-cancelled-trains"
    {...props}
  />
);

export const CommuterRailReliability = ({
  reliability,
  agg,
  startDate,
  endDate,
}: CommuterRailReliabilityProps) => {
  const data = reliability.data ?? [];
  const stats = reliability.data ? getCommuterRailStats(reliability.data) : null;
  const periods = commuterRailTripPeriods(data);
  const dropped = totalTrips(periods);
  const ready = [reliability, startDate, endDate];
  const loading = reliability.isLoading;

  return (
    <>
      {(loading || stats) && (
        <StatCardGrid>
          <StatCard label="Trains on time" value={formatPercent(stats?.onTime)} loading={loading} />
          <StatCard
            label="Peak on time"
            value={formatPercent(stats?.peakOnTime)}
            loading={loading}
          />
          <StatCard
            label="Cancelled trains"
            value={formatPercent(dropped.share)}
            unit={`${formatCount(stats?.cancelled)} trains`}
            loading={loading}
          />
        </StatCardGrid>
      )}
      <Widget
        title={
          <TitleWithInfo
            title="Trains on time"
            info="A train is on time if it reaches its last stop no more than 5 minutes after the scheduled time, the standard in the MBTA’s Service Delivery Policy. A cancelled train counts as not on time."
          />
        }
        ready={ready}
      >
        <CommuterRailOnTimeGraph data={data} agg={agg} startDate={startDate!} endDate={endDate!} />
      </Widget>
      <Widget
        title={
          <TitleWithInfo
            title="Cancelled trains"
            info="Trains the MBTA reports as cancelled, out of every train scheduled. It’s the same measure as the home page’s Dropped trips column for Commuter Rail."
          />
        }
        ready={ready}
      >
        <CancelledTrainsGraph
          periods={periods}
          agg={agg}
          startDate={startDate!}
          endDate={endDate!}
        />
      </Widget>
    </>
  );
};
