import type { UseQueryResult } from '@tanstack/react-query';
import { Widget } from '../../common/components/widgets';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { ReliabilityGraph } from './charts/ReliabilityGraph';
import { TripsDroppedGraph } from './charts/TripsDroppedGraph';
import { periodName } from './charts/timeAxis';
import { commuterRailTripPeriods, totalTrips } from './tripsDropped';
import { formatCount, getCommuterRailStats, percent, toPoints } from './utils';

interface CommuterRailReliabilityProps {
  reliability: UseQueryResult<ReliabilityEntry[]>;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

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

  return (
    <>
      {stats && (
        <StatCardGrid>
          <StatCard label="Trains on time" value={formatPercent(stats.onTime)} />
          <StatCard label="Peak on time" value={formatPercent(stats.peakOnTime)} />
          <StatCard
            label="Trains cancelled"
            value={formatPercent(dropped.share)}
            unit={`${formatCount(stats.cancelled)} trains`}
          />
        </StatCardGrid>
      )}
      <Widget
        title="On-time performance"
        subtitle="Share of trains meeting MBTA schedule adherence"
        ready={ready}
      >
        <ReliabilityGraph
          datasetName="reliability-on-time-performance"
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
              data: toPoints(data, (e) =>
                percent(e.offPeak?.otpNumerator, e.offPeak?.otpDenominator)
              ),
            },
          ]}
          agg={agg}
          startDate={startDate!}
          endDate={endDate!}
          kind="percent"
          valueAxisLabel="On time"
        />
      </Widget>
      <Widget
        title={
          <TitleWithInfo
            title="Trains cancelled"
            info="Trains the MBTA reports as cancelled, out of every train scheduled. It's the same measure as the home page's Trips dropped column for Commuter Rail."
          />
        }
        subtitle={
          dropped.share == null
            ? `Share of scheduled trains cancelled, per ${periodName(agg)}`
            : `${formatPercent(dropped.share)} of ${dropped.scheduled.toLocaleString()} scheduled trains in these dates`
        }
        ready={ready}
      >
        <TripsDroppedGraph
          periods={periods}
          line="line-commuter-rail"
          agg={agg}
          startDate={startDate!}
          endDate={endDate!}
          noun="trains"
          verb="cancelled"
          datasetName="cr-cancelled-trains"
        />
      </Widget>
    </>
  );
};
