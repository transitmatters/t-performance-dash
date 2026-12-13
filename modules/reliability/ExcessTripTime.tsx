import type { ReactNode } from 'react';
import { useExcessTripTimeData } from '../../common/api/hooks/reliability';
import { Widget } from '../../common/components/widgets';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { useReliabilityDirection } from '../../common/hooks/usePageFilters';
import { LINE_COLORS } from '../../common/constants/colors';
import { TODAY_STRING } from '../../common/constants/dates';
import { formatPercent } from '../../common/utils/percent';
import type { AggType } from '../speed/constants/speeds';
import { ExcessTimeBars } from './charts/ExcessTimeBars';
import { ReliabilityGraph } from './charts/ReliabilityGraph';
import {
  excessTravel,
  excessTripTime,
  excessWait,
  formatMinutes,
  PERIODS,
  sumEttRows,
  toEttRows,
  withinFiveShare,
  withinTwentyShare,
} from './excessTripTimeUtils';
import type { EttRow, ExcessTripTimeLine } from './excessTripTimeUtils';
import type { ReliabilityChartProps } from './utils';
import { formatCount, toPoints } from './utils';

interface ExcessTripTimeProps {
  line: ExcessTripTimeLine;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

/** A line's excess trip time for the dates, in the direction the page shows. */
export const useExcessTripTimeRows = (
  line: ExcessTripTimeLine,
  agg: AggType,
  startDate?: string,
  endDate?: string
) => {
  const { value: direction } = useReliabilityDirection();
  const ett = useExcessTripTimeData(
    { line, start_date: startDate, end_date: endDate, agg },
    Boolean(startDate && endDate)
  );
  return { ett, rows: toEttRows(ett.data ?? [], direction) };
};

type EttChartProps = ReliabilityChartProps & { line: ExcessTripTimeLine; rows: EttRow[] };

export const RidersWithinGraph = ({ rows, ...props }: EttChartProps) => (
  <ReliabilityGraph
    datasetName="reliability-riders-within"
    embedChart="excess-riders"
    kind="percent"
    data={[
      { label: 'Within 5 min', data: toPoints(rows, (row) => withinFiveShare(row.sums)) },
      { label: 'Within 20 min', data: toPoints(rows, (row) => withinTwentyShare(row.sums)) },
    ]}
    valueAxisLabel="Riders"
    {...props}
  />
);

export const RidersPeakGraph = ({ rows, ...props }: EttChartProps) => {
  // No period is the headline, so none is filled. The two peaks are the line's color and a light
  // tint of it (the line's darker shade is too close to tell apart), and off-peak keeps the gray.
  const periodStyles = {
    amPeak: { fill: false },
    pmPeak: { color: `${LINE_COLORS[props.line]}80` },
    offPeak: undefined,
  };
  return (
    <ReliabilityGraph
      datasetName="reliability-riders-peak"
      embedChart="excess-peak"
      kind="percent"
      data={PERIODS.map(({ key, label }) => ({
        label,
        data: toPoints(rows, (row) => withinFiveShare(row.sums?.byPeriod[key])),
        style: periodStyles[key],
      }))}
      valueAxisLabel="Riders within 5 min"
      {...props}
    />
  );
};

/** The MBTA's own subway reliability measure, for the lines it publishes it for. */
export const ExcessTripTime = ({ line, agg, startDate, endDate }: ExcessTripTimeProps) => {
  const { ett, rows } = useExcessTripTimeRows(line, agg, startDate, endDate);
  // Whether the line has any data at all. A range that's merely too recent still shows its charts,
  // since the MBTA publishes weeks behind; a line with nothing published shows no section.
  const coverage = useExcessTripTimeData({
    line,
    start_date: '2021-01-01',
    end_date: TODAY_STRING,
    agg: 'monthly',
  });
  const totals = sumEttRows(rows);
  const ready = [ett, startDate, endDate];
  const loading = ett.isLoading;

  if (!startDate || !endDate || coverage.data?.length === 0) return null;
  const chartProps = { line, rows, agg, startDate, endDate };

  const card = (title: string, info: string, chart: ReactNode) => (
    <Widget title={<TitleWithInfo title={title} info={info} />} ready={ready}>
      {chart}
    </Widget>
  );

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-foreground">Excess trip time</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          How much longer riders’ trips took than the MBTA’s baseline, from its fare and train data.
          The MBTA publishes it monthly, about five weeks behind.
        </p>
      </div>
      {(loading || rows.length > 0) && (
        <StatCardGrid>
          <StatCard
            label="Riders within 5 min"
            value={formatPercent(withinFiveShare(totals))}
            loading={loading}
          />
          <StatCard
            label="Riders within 20 min"
            value={formatPercent(withinTwentyShare(totals))}
            loading={loading}
          />
          <StatCard
            label="Riders per day"
            value={formatCount(totals.days ? totals.riders / totals.days : undefined)}
            loading={loading}
          />
          <StatCard
            label="Excess trip time"
            value={formatMinutes(excessTripTime(totals))}
            unit="min per rider"
            loading={loading}
          />
          <StatCard
            label="Excess wait"
            value={formatMinutes(excessWait(totals))}
            unit="min"
            loading={loading}
          />
          <StatCard
            label="Excess travel"
            value={formatMinutes(excessTravel(totals))}
            unit="min"
            loading={loading}
          />
        </StatCardGrid>
      )}
      {card(
        'Riders within 5 and 20 min of baseline',
        'The MBTA’s reliability standard for the subway: the share of riders whose trip, waiting plus riding, took at most 5 minutes longer than the baseline. The baseline is the fastest the trip has run in a typical month since 2021, with the wait the best schedule allows, so it’s a stretch rather than the timetable.',
        <RidersWithinGraph {...chartProps} />
      )}
      {card(
        'Riders within 5 min, peak and off-peak',
        'Peak is weekdays 7–9 AM and 4–6:30 PM, as the MBTA’s Service Delivery Policy defines it. Weekends and holidays are off-peak.',
        <RidersPeakGraph {...chartProps} />
      )}
      {card(
        'Excess wait and travel per rider',
        'Excess wait comes from gaps between trains: a wait is taken as half the gap a rider arrived in, so long gaps count for more. Excess travel is time on board beyond the baseline, from slow zones and long dwells. Either can drop below zero when trains do better than the baseline.',
        <ExcessTimeBars {...chartProps} />
      )}
    </>
  );
};
