import { useRef } from 'react';
import { Bar } from '@chartjs-components';

import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';

import { useLinePage } from '../../../common/hooks/usePageParams';
import { useChartTheme } from '../../../common/utils/chartTheme';
import { hexWithAlpha } from '../../../common/utils/general';
import { formatShare } from '../../../common/utils/percent';
import { useBreakpoint } from '../../../common/hooks/useBreakpoint';
import { ChartStack } from '../../../common/components/charts/ChartStack';
import { ChartActions } from '../../../common/components/charts/ChartActions';
import { ChartDiv } from '../../../common/components/charts/ChartDiv';
import type { DelayRow } from '../reasonSeries';
import {
  type DelayAgg,
  AGG_PERIOD,
  DELAY_BAR,
  alignDelayYAxis,
  barAxisBounds,
  delayAxisTicks,
  delayMeasure,
  delayPeriodTitle,
  delayTimeAxis,
  formatDelay,
} from '../format';
import type { DelayReasonKey } from '../constants/reasons';
import { REASON_BY_KEY, reasonFill, reasonLabel } from '../constants/reasons';
import { hideZeroUnlessAllZero } from '../../../common/components/charts/hoverCard/external';
import { DelaysEmbedButton } from '../DelaysEmbedButton';

interface DelayTotalBarsProps {
  data: DelayRow[];
  startDate: string;
  endDate: string;
  agg: DelayAgg;
  focus: DelayReasonKey | null;
  /** Fill the parent's height and leave out the buttons, as an embed does. */
  fill?: boolean;
}

export const DelayTotalBars = ({
  data,
  startDate,
  endDate,
  agg,
  focus,
  fill = false,
}: DelayTotalBarsProps) => {
  const { line, color: lineColor, linePath } = useLinePage();
  const ref = useRef(null);
  const chartTheme = useChartTheme();
  const isMobile = !useBreakpoint('md');
  const period = AGG_PERIOD[agg];
  const timeAxis = delayTimeAxis(agg);

  const labels = data.map((point) => point.date);
  const totals = data.map((point) => point.total_delay_time);
  const reason = focus ? REASON_BY_KEY[focus] : null;
  // Subway and bus rows say how long alerts were up; Commuter Rail rows only the announced delay
  const measure = delayMeasure(data.some((point) => point.delay_alert_minutes != null));

  const datasets = reason
    ? [
        {
          ...DELAY_BAR,
          label: reasonLabel(reason, line),
          backgroundColor: reasonFill(reason.key),
          data: data.map((point) => point[reason.key]),
        },
        {
          ...DELAY_BAR,
          label: 'Everything else',
          backgroundColor: hexWithAlpha(lineColor, 0.3),
          data: data.map((point, index) => Math.max(0, totals[index] - point[reason.key])),
        },
      ]
    : [{ ...DELAY_BAR, label: measure, backgroundColor: lineColor, data: totals }];

  return (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <ChartDiv isMobile={isMobile} fill={fill}>
        <Bar
          id={`delayTotals-${linePath}`}
          role="img"
          aria-label={`${measure} per ${period}`}
          height={isMobile ? 240 : 200}
          ref={ref}
          data={{ labels, datasets }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            plugins: {
              // The page names a highlighted cause in the cause list; an embed needs the legend.
              legend: {
                display: fill && Boolean(reason),
                position: 'bottom',
                onClick: () => undefined,
                labels: { boxWidth: 12, color: chartTheme.tick },
              },
              tooltip: {
                filter: hideZeroUnlessAllZero,
                callbacks: {
                  title: (context) => delayPeriodTitle(agg, context[0]?.label ?? ''),
                  hoverCard: (items) => {
                    const point = data[items[0]?.dataIndex];
                    if (!point) return null;
                    const total = point.total_delay_time;
                    // Commuter Rail rows have only the announced delay, so there's nothing to compare
                    const isActual = point.delay_alert_minutes != null;
                    const rows: {
                      label: string;
                      value: string;
                      detail?: string;
                      color?: string;
                    }[] = [];
                    if (reason) {
                      const minutes = point[reason.key];
                      rows.push({
                        label: reasonLabel(reason, line),
                        value: formatDelay(minutes),
                        detail: total
                          ? `${formatShare(minutes / total)} of the ${period}`
                          : undefined,
                        color: reason.color,
                      });
                    }
                    if (isActual) {
                      rows.push({
                        label: "MBTA's estimate",
                        value: formatDelay(point.stated_delay_time),
                      });
                    }
                    return {
                      hero: {
                        value: formatDelay(total),
                        caption: delayMeasure(isActual),
                        color: lineColor,
                      },
                      rows,
                    };
                  },
                },
              },
            },
            scales: {
              y: {
                stacked: true,
                min: 0,
                afterFit: alignDelayYAxis,
                border: { display: false },
                grid: { color: chartTheme.grid },
                ticks: { color: chartTheme.tick, ...delayAxisTicks(Math.max(0, ...totals)) },
                title: {
                  display: true,
                  text: measure,
                  color: chartTheme.tick,
                },
              },
              x: {
                stacked: true,
                type: 'time',
                ...barAxisBounds(data, startDate, endDate, agg),
                offset: false,
                grid: { display: false },
                border: { color: chartTheme.axisBorder },
                time: timeAxis.time,
                ticks: { ...timeAxis.ticks, color: chartTheme.tick },
                adapters: { date: { locale: enUS } },
              },
            },
          }}
        />
      </ChartDiv>
      <ChartActions
        datasetName="delay-totals"
        chartRef={ref}
        csv={data}
        startDate={startDate}
        endDate={endDate}
        embed={<DelaysEmbedButton chart="total" />}
      />
    </ChartStack>
  );
};
