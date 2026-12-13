import type { UseQueryResult } from '@tanstack/react-query';
import { Widget } from '../../common/components/widgets';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { ReliabilityGraph } from './charts/ReliabilityGraph';
import type { ReliabilityChartProps } from './utils';
import { formatCount, getTheRideStats, percent, perDay, toPoints } from './utils';

interface TheRideReliabilityProps {
  reliability: UseQueryResult<ReliabilityEntry[]>;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

// MBTA's published RIDE OTP counts rider no-shows as on time; only computable from Jan 2026.
const mbtaOtp = (e: ReliabilityEntry) =>
  e.noShows != null && e.missed != null
    ? percent((e.onTime ?? 0) + e.noShows, (e.completed ?? 0) + e.missed + e.noShows)
    : undefined;

type RideChartProps = ReliabilityChartProps & { data: ReliabilityEntry[] };

export const RideOnTimeGraph = ({ data, ...props }: RideChartProps) => (
  <ReliabilityGraph
    datasetName="reliability-on-time-performance"
    embedChart="on-time"
    line="line-RIDE"
    data={[
      { label: 'On time', data: toPoints(data, (e) => percent(e.onTime, e.completed)) },
      ...(data.some((e) => e.noShows != null)
        ? [
            {
              label: 'MBTA on-time rate (no-shows count as on time)',
              data: toPoints(data, mbtaOtp),
            },
          ]
        : []),
    ]}
    kind="percent"
    valueAxisLabel="On time"
    {...props}
  />
);

export const RideTripsGraph = ({ data, ...props }: RideChartProps) => (
  <ReliabilityGraph
    datasetName="ride-trips"
    embedChart="trips"
    line="line-RIDE"
    data={[
      { label: 'Completed', data: toPoints(data, (e) => perDay(e, e.completed)) },
      { label: 'Requested', data: toPoints(data, (e) => perDay(e, e.requests)) },
    ]}
    kind="count"
    valueAxisLabel="Trips per day"
    {...props}
  />
);

/** Missed trips and no-shows, which the MBTA reports from September 2025. */
export const RideMissedGraph = ({ data, ...props }: RideChartProps) => (
  <ReliabilityGraph
    datasetName="ride-missed-trips"
    embedChart="missed"
    line="line-RIDE"
    data={[
      { label: 'Missed trips', data: toPoints(data, (e) => perDay(e, e.missed)) },
      { label: 'Rider no-shows', data: toPoints(data, (e) => perDay(e, e.noShows)) },
    ]}
    kind="count"
    valueAxisLabel="Per day"
    {...props}
  />
);

export const TheRideReliability = ({
  reliability,
  agg,
  startDate,
  endDate,
}: TheRideReliabilityProps) => {
  const data = reliability.data ?? [];
  const stats = reliability.data ? getTheRideStats(reliability.data) : null;
  const ready = [reliability, startDate, endDate];
  const loading = reliability.isLoading;
  const hasNoShows = data.some((e) => e.noShows != null);
  const chartProps = { data, agg, startDate: startDate!, endDate: endDate! };

  return (
    <>
      {(loading || stats) && (
        <StatCardGrid>
          <StatCard
            label="Completed trips on time"
            value={formatPercent(stats?.onTime)}
            loading={loading}
          />
          <StatCard
            label="Completed trips per day"
            value={formatCount(stats?.tripsPerDay)}
            loading={loading}
          />
          <StatCard label="Missed trips" value={formatCount(stats?.missed)} loading={loading} />
        </StatCardGrid>
      )}
      <Widget
        title={
          <TitleWithInfo
            title="Completed trips on time"
            info="Completed trips that picked up on time, out of every completed trip. The MBTA’s own figure, shown from January 2026, also counts rider no-shows as on time and missed trips as late."
          />
        }
        ready={ready}
      >
        <RideOnTimeGraph {...chartProps} />
      </Widget>
      <Widget title="Trips per day" ready={ready}>
        <RideTripsGraph {...chartProps} />
      </Widget>
      {hasNoShows && (
        <Widget title="Missed trips and no-shows per day" ready={ready}>
          <RideMissedGraph {...chartProps} />
        </Widget>
      )}
    </>
  );
};
