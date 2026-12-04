import { useRef } from 'react';
import { Bar } from '@chartjs-components';

import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';

import { useLinePage } from '../../../common/hooks/usePageParams';
import { drawSimpleTitle } from '../../../common/components/charts/Title';
import { useChartTheme } from '../../../common/utils/chartTheme';
import { formatPercent } from '../../../common/utils/percent';
import { useBreakpoint } from '../../../common/hooks/useBreakpoint';
import { ChartStack } from '../../../common/components/charts/ChartStack';
import { ChartActions } from '../../../common/components/charts/ChartActions';
import { ChartDiv } from '../../../common/components/charts/ChartDiv';
import { DelaysEmbedButton } from '../DelaysEmbedButton';
import type { LineDelays } from '../../../common/types/delays';
import {
  type DelayAgg,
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
import { reasonFill } from '../constants/reasons';
import type { ReasonSeries } from '../reasonSeries';
import { hasShare, minShareMinutes, periodTotals, shareValues } from '../reasonSeries';
import { hideZeroUnlessAllZero } from '../../../common/components/charts/hoverCard/external';

interface DelayBreakdownGraphProps {
  data: LineDelays[];
  series: ReasonSeries[];
  /** Minutes stacks absolute delay time; share normalises each period to 100% of all delay. */
  mode: 'minutes' | 'share';
  startDate: string;
  endDate: string;
  /** Text alternative for the canvas. */
  summary?: string;
  showTitle?: boolean;
  agg?: DelayAgg;
  /** A cause picked in the cause list: it moves to the bottom of each bar and the rest dim. */
  focus?: DelayReasonKey | null;
  /** Fill the parent's height and leave out the buttons, as an embed does. */
  fill?: boolean;
}

export const DelayBreakdownGraph = ({
  data,
  series,
  mode,
  startDate,
  endDate,
  summary,
  showTitle = false,
  agg = 'weekly',
  focus = null,
  fill = false,
}: DelayBreakdownGraphProps) => {
  const { linePath } = useLinePage();
  const ref = useRef(null);
  const chartTheme = useChartTheme();
  const isMobile = !useBreakpoint('md');
  const labels = data.map((point) => point.date);
  const isShare = mode === 'share';
  const timeAxis = delayTimeAxis(agg);
  // Taller than the delay chart above by about its legend, so the bars come out as tall. Past a
  // dozen causes (long ranges) the legend takes another line.
  const longLegend = series.length > 12;
  const height = isMobile ? (longLegend ? 'h-88' : 'h-84') : longLegend ? 'h-80' : 'h-72';
  const measure = delayMeasure(data.some((point) => point.delay_alert_minutes != null));
  // On the baseline, the picked cause reads across periods the way it does in the totals chart
  const layers = focus
    ? [...series].toSorted((a, b) => Number(b.id === focus) - Number(a.id === focus))
    : series;

  const totals = periodTotals(data);
  const floor = minShareMinutes(totals);
  // Too little delay to say anything about the mix, so the period is left blank.
  const showsShare = (index: number) => !isShare || hasShare(totals[index], floor);
  const minutesOf = (item: { datasetIndex: number; dataIndex: number }) =>
    layers[item.datasetIndex].values[item.dataIndex];

  return (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <ChartDiv isMobile={isMobile} fill={fill} height={height}>
        <Bar
          id={`breakdownDelay-${mode}-${linePath}`}
          role="img"
          aria-label={summary}
          height={isMobile ? 240 : 200}
          ref={ref}
          data={{
            labels,
            datasets: layers.map((layer) => ({
              ...DELAY_BAR,
              label: layer.label,
              backgroundColor: focus && layer.id !== focus ? reasonFill(layer.id, 0.3) : layer.fill,
              // A hairline in the card's color between the causes in a bar, so two close colors stay apart
              borderColor: chartTheme.surface,
              borderWidth: { top: 1, right: 0, bottom: 0, left: 0 },
              data: isShare ? shareValues(layer.values, totals, floor) : layer.values,
            })),
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            layout: {
              padding: {
                top: showTitle ? 25 : 0,
              },
            },
            interaction: {
              intersect: false,
            },
            plugins: {
              tooltip: {
                mode: 'index',
                position: 'nearest',
                // Biggest contributor first, and no rows for reasons that were silent that period.
                itemSort: (a, b) => minutesOf(b) - minutesOf(a),
                // A period left blank still lists the causes it had, by minutes.
                filter: (item, index, items) =>
                  showsShare(item.dataIndex)
                    ? hideZeroUnlessAllZero(item, index, items)
                    : minutesOf(item) > 0 || totals[item.dataIndex] === 0,
                callbacks: {
                  title: (context) => delayPeriodTitle(agg, context[0]?.label ?? ''),
                  label: (tooltipItem) => {
                    const { y } = tooltipItem.parsed;
                    const time = formatDelay(minutesOf(tooltipItem));
                    return showsShare(tooltipItem.dataIndex) && isShare
                      ? `${tooltipItem.dataset.label}: ${formatPercent(y ?? 0)} (${time})`
                      : `${tooltipItem.dataset.label}: ${time}`;
                  },
                },
              },
              // The cause list sits at the top of the page, two cards up, so the chart keeps its own
              // color key. It never filters: the cause list is the only filter.
              legend: {
                display: true,
                position: 'bottom',
                onClick: () => undefined,
                labels: {
                  boxWidth: 12,
                  color: chartTheme.tick,
                },
              },
              title: {
                // empty title to set font and leave room for drawTitle fn
                display: showTitle,
                text: '',
              },
            },
            scales: {
              y: {
                stacked: true,
                min: 0,
                // Chart.js treats undefined as unset, falling back to its defaults
                max: isShare ? 100 : undefined,
                afterFit: alignDelayYAxis,
                display: true,
                border: { display: false },
                grid: { color: chartTheme.grid },
                ticks: {
                  color: chartTheme.tick,
                  ...(isShare
                    ? { callback: (value: string | number) => `${value}%` }
                    : delayAxisTicks(Math.max(0, ...totals))),
                },
                title: {
                  display: true,
                  text: isShare ? 'Share of all delay time' : measure,
                  color: chartTheme.tick,
                },
              },
              x: {
                stacked: true,
                type: 'time',
                ...barAxisBounds(data, startDate, endDate, agg),
                offset: false,
                // Vertical rules add noise without helping readers compare values.
                grid: { display: false },
                border: { color: chartTheme.axisBorder },
                time: timeAxis.time,
                ticks: { ...timeAxis.ticks, color: chartTheme.tick },
                adapters: {
                  date: {
                    locale: enUS,
                  },
                },
                display: true,
                title: {
                  display: false,
                  text: ``,
                },
              },
            },
          }}
          plugins={[
            {
              id: 'customTitle',
              afterDraw: (chart) => {
                if (showTitle) drawSimpleTitle(`Delays`, chart);
              },
            },
          ]}
        />
      </ChartDiv>
      <ChartActions
        datasetName="delays-by-reason"
        chartRef={ref}
        csv={data}
        startDate={startDate}
        endDate={endDate}
        embed={<DelaysEmbedButton chart="breakdown" />}
      />
    </ChartStack>
  );
};
