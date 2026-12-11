import { useCallback, useMemo, useRef } from 'react';
import type { TooltipItem } from 'chart.js';
import { TimeSeriesChart } from '../../../common/components/charts/TimeSeriesChart';
import type { ValueAxis } from '../../../common/components/charts/TimeSeriesChart';
import type { HoverCardContent } from '../../../common/components/charts/hoverCard/types';
import { ChartStack } from '../../../common/components/charts/ChartStack';
import { ChartActions } from '../../../common/components/charts/ChartActions';
import { NoDataNotice } from '../../../common/components/notices/NoDataNotice';
import { LINE_COLORS } from '../../../common/constants/colors';
import type { Line } from '../../../common/types/lines';
import type { ChartDatasetName } from '../../../common/utils/chartTitles';
import { formatPercent } from '../../../common/utils/percent';
import { useLineColorKey } from '../../../common/utils/router';
import type { AggType } from '../../speed/constants/speeds';
import type { TripPeriod } from '../tripsDropped';
import { droppedPercent } from '../tripsDropped';
import { ReliabilityEmbedButton } from '../ReliabilityEmbedButton';

interface TripsDroppedGraphProps {
  periods: TripPeriod[];
  line: Line;
  agg: AggType;
  startDate: string;
  endDate: string;
  /** "trips" or "trains" */
  noun: string;
  /** "dropped" or "cancelled" */
  verb: string;
  datasetName: ChartDatasetName;
  /** Fill the parent's height, as an embed does. */
  fill?: boolean;
}

const HIDDEN_LEGEND = { visible: false };

// Not fixed at 100%: a line that drops 1% of its trips would be a sliver at the bottom
const VALUE_AXIS: ValueAxis = { min: 0, renderTickLabel: (value) => `${value}%` };

/** One bar per period: the share of scheduled trips that didn't run. */
export const TripsDroppedGraph = ({
  periods,
  line,
  agg,
  startDate,
  endDate,
  noun,
  verb,
  datasetName,
  fill = false,
}: TripsDroppedGraphProps) => {
  const colorKey = useLineColorKey(line) ?? line;
  const color = LINE_COLORS[colorKey];
  const ref = useRef(null);

  const data = useMemo(
    () => [
      {
        label: `Share of ${noun} ${verb}`,
        data: periods.map((period) => ({
          date: period.date,
          value: droppedPercent(period) ?? null,
        })),
        style: { bar: true, color },
      },
    ],
    [periods, noun, verb, color]
  );

  const hoverCard = useCallback(
    (items: TooltipItem<'line'>[]): HoverCardContent | null => {
      const period = periods[items[0]?.dataIndex];
      if (!period?.scheduled) return null;
      const counts = `${period.dropped.toLocaleString()} of ${period.scheduled.toLocaleString()}`;
      return {
        hero: { value: formatPercent(droppedPercent(period)), unit: verb, color },
        rows: [
          { label: `${noun[0].toUpperCase()}${noun.slice(1)} ${verb}`, value: counts },
          ...(period.waived != null
            ? [{ label: 'Excused by the MBTA (a waiver)', value: period.waived.toLocaleString() }]
            : []),
        ],
      };
    },
    [periods, noun, verb, color]
  );

  if (data[0].data.every((point) => point.value == null)) {
    return <NoDataNotice isLineMetric />;
  }

  return (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <TimeSeriesChart
        chartRef={ref}
        data={data}
        timeAxis={{ agg, from: startDate, to: endDate }}
        valueAxis={VALUE_AXIS}
        legend={HIDDEN_LEGEND}
        hoverCard={hoverCard}
        fill={fill}
      />
      <ChartActions
        datasetName={datasetName}
        chartRef={ref}
        startDate={startDate}
        endDate={endDate}
        embed={<ReliabilityEmbedButton chart="dropped" />}
      />
    </ChartStack>
  );
};
