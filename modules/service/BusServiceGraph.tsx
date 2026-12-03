import { useCallback, useMemo, useRef } from 'react';
import type { TooltipItem } from 'chart.js';

import { useLinePage } from '../../common/hooks/usePageParams';
import { ChartStack } from '../../common/components/charts/ChartStack';
import { ChartActions } from '../../common/components/charts/ChartActions';
import type { HoverCardContent } from '../../common/components/charts/hoverCard/types';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { hexWithAlpha } from '../../common/utils/general';
import type { AggType } from '../speed/constants/speeds';
import { formatDeliveredPct } from '../overview/BusServiceChart';
import { ScheduledAndDeliveredGraph } from './ScheduledAndDeliveredGraph';
import type { BusServicePeriod } from './utils/busService';
import { PERIOD_NOUNS } from './utils/busService';

interface BusServiceGraphProps {
  periods: BusServicePeriod[];
  agg: AggType;
  startDate: string;
  endDate: string;
}

/** A bus route's scheduled trips per day, and how many of them ran where LAMP counts them. */
export const BusServiceGraph = ({ periods, agg, startDate, endDate }: BusServiceGraphProps) => {
  const { color } = useLinePage();
  const ref = useRef(null);
  const perDay = agg === 'daily' ? '' : ' a day';

  const scheduledDataset = useMemo(
    () => ({
      label: 'Scheduled trips',
      data: periods.map(({ date, scheduled }) => ({ date, value: scheduled })),
      style: { fillPattern: 'striped' as const },
    }),
    [periods]
  );
  const runDataset = useMemo(
    () => ({
      label: 'Trips run (est.)',
      data: periods.map(({ date, run }) => ({ date, value: Math.round(run) })),
    }),
    [periods]
  );

  const hoverCard = useCallback(
    (items: TooltipItem<'line'>[]): HoverCardContent | null => {
      const period = periods[items[0]?.dataIndex];
      if (!period) return null;
      const scheduledRow = {
        label: 'Scheduled',
        value: `${Math.round(period.scheduled)}${perDay}`,
        color: hexWithAlpha(color, 0.4),
        borderColor: color,
      };
      if (!period.trips) {
        return {
          hero: {
            value: `${Math.round(period.scheduled)}`,
            unit: `trips scheduled${perDay}`,
            color,
          },
        };
      }
      const { scheduled: periodScheduled, dropped } = period.trips;
      return {
        hero: { value: `${Math.round(period.run)}`, unit: `trips run${perDay} (est.)`, color },
        rows: [
          scheduledRow,
          {
            label: 'Service delivered',
            value: formatDeliveredPct(100 * (1 - dropped / periodScheduled)),
          },
          {
            label: agg === 'daily' ? 'Trips dropped' : `Dropped this ${PERIOD_NOUNS[agg]}`,
            value: `${dropped.toLocaleString()} of ${periodScheduled.toLocaleString()}`,
          },
        ],
      };
    },
    [periods, perDay, color, agg]
  );

  const csv = useMemo(
    () =>
      periods.map(({ date, scheduled, run, trips }) => ({
        date,
        scheduled_trips_per_day: scheduled,
        trips_run_per_day_est: Number.isFinite(run) ? Math.round(run) : '',
        period_scheduled_trips: trips?.scheduled ?? '',
        period_dropped_trips_est: trips?.dropped ?? '',
      })),
    [periods]
  );

  if (!periods.length) return <NoDataNotice isLineMetric />;

  return (
    <ChartStack>
      <ScheduledAndDeliveredGraph
        valueAxisLabel="Trips per day"
        scheduled={scheduledDataset}
        delivered={runDataset}
        hoverCard={hoverCard}
        startDate={startDate}
        endDate={endDate}
        agg={agg}
        chartRef={ref}
      />
      <ChartActions
        datasetName="bus-service"
        chartRef={ref}
        csv={csv}
        startDate={startDate}
        endDate={endDate}
      />
    </ChartStack>
  );
};
