import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Line } from '@chartjs-components';

import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';
import Annotation from 'chartjs-plugin-annotation';

import { useLinePage } from '../../common/hooks/usePageParams';
import { CHART_COLORS, COLORS } from '../../common/constants/colors';
import type { DeliveredTripMetrics } from '../../common/types/dataPoints';
import { drawSimpleTitle } from '../../common/components/charts/Title';
import { hexWithAlpha } from '../../common/utils/general';
import { formatPercent } from '../../common/utils/percent';
import { useBreakpoint } from '../../common/hooks/useBreakpoint';
import type { ParamsType } from '../speed/constants/speeds';
import { explainGaps, useOtherLineShutdowns, usePageShutdowns } from '../shutdowns';
import { ChartStack } from '../../common/components/charts/ChartStack';
import { ChartDiv } from '../../common/components/charts/ChartDiv';
import { ChartActions } from '../../common/components/charts/ChartActions';
import {
  getMajorEventAnnotations,
  hideGapsExplainedByEvents,
  useMajorEvents,
} from '../../common/utils/majorEvents';
import { getNoDataSinceLatestAnnotation, getShuttlingBlockAnnotations } from './utils/graphUtils';

interface PercentageServiceGraphProps {
  data: Pick<DeliveredTripMetrics, 'date' | 'miles_covered'>[];
  calculatedData: { scheduled: number[]; peak: number[] };
  config: ParamsType;
  startDate: string;
  endDate: string;
  comparison: 'Historical Maximum' | 'Scheduled';
  showTitle?: boolean;
  fill?: boolean;
  /** The chart's embed button, shown with its other actions. */
  embed?: ReactNode;
}

export const PercentageServiceGraph = ({
  data,
  calculatedData,
  config,
  startDate,
  endDate,
  comparison,
  showTitle = false,
  fill = false,
  embed,
}: PercentageServiceGraphProps) => {
  const { line, color: lineColor, linePath, lineShort } = useLinePage();
  const { tooltipFormat, unit, callbacks } = config;

  const isMobile = !useBreakpoint('md');
  const ref = useRef(null);
  const shutdowns = usePageShutdowns('line', startDate, endDate);

  const events = useMajorEvents(line, startDate, endDate);

  const otherShutdowns = useOtherLineShutdowns(lineShort, startDate, endDate);

  const labels = data.map((point) => point.date);
  const shuttlingBlocks = hideGapsExplainedByEvents(
    explainGaps(getShuttlingBlockAnnotations(data), shutdowns, {
      startDate,
      endDate,
      agg: config.agg,
    }),
    events
  );
  const compareToScheduled = comparison === 'Scheduled';
  const chart = (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <ChartDiv isMobile={isMobile} fill={fill}>
        <Line
          id={`service-percentage-${linePath}`}
          height={isMobile ? 200 : 240}
          ref={ref}
          redraw={true}
          data={{
            labels,
            datasets: [
              {
                label: `% of ${comparison}`,
                borderColor: lineColor,
                pointRadius: 0,
                pointHoverRadius: 6,
                pointBorderWidth: 0,
                stepped: true,
                fill: true,
                pointHoverBackgroundColor: lineColor,
                backgroundColor: hexWithAlpha(lineColor, 0.8),
                data: compareToScheduled ? calculatedData.scheduled : calculatedData.peak,
              },
              {
                // This null dataset produces the entry in the legend for the baseline annotation.
                label: `100%`,
                backgroundColor: CHART_COLORS.ANNOTATIONS,
                data: null,
              },
            ],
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
                callbacks: {
                  ...callbacks,
                  hoverCard: (items) => {
                    const percent = items.find((item) => item.datasetIndex === 0)?.parsed.y;
                    if (!percent) return null;
                    return {
                      hero: { value: formatPercent(percent), color: lineColor },
                      meter: {
                        fraction: percent / 100,
                        label: `of ${comparison.toLowerCase()}`,
                        color: lineColor,
                      },
                    };
                  },
                },
              },
              legend: {
                position: 'bottom',
                labels: {
                  boxWidth: 15,
                },
              },
              title: {
                // empty title to set font and leave room for drawTitle fn
                display: showTitle,
                text: '',
              },
              annotation: {
                // Add your annotations here
                annotations: [
                  {
                    type: 'line',
                    yMin: 100,
                    yMax: 100,
                    borderColor: CHART_COLORS.ANNOTATIONS,
                    // corresponds to null dataset index.
                    display: (ctx) => ctx.chart.isDatasetVisible(1),
                    borderWidth: 2,
                  },
                  ...shuttlingBlocks,
                  ...getNoDataSinceLatestAnnotation(labels),
                  ...getMajorEventAnnotations(events),
                  ...otherShutdowns.annotations,
                ],
              },
            },
            scales: {
              y: {
                min: 0,
                display: true,
                ticks: {
                  color: COLORS.design.subtitleGrey,
                  callback: (value) => `${value}%`,
                },
                title: {
                  display: true,
                  text: 'Percentage',
                  color: COLORS.design.subtitleGrey,
                },
              },
              x: {
                min: startDate,
                max: endDate,
                type: 'time',
                time: {
                  unit: unit,
                  tooltipFormat: tooltipFormat,
                  displayFormats: {
                    month: 'MMM',
                  },
                },
                ticks: {
                  color: COLORS.design.subtitleGrey,
                },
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
              afterDraw: (chartInstance) => {
                if (!data) {
                  // No data is present
                  const { ctx } = chartInstance;
                  const { width } = chartInstance;
                  const { height } = chartInstance;
                  chartInstance.clear();

                  ctx.save();
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.font = "16px normal 'Helvetica Nueue'";
                  ctx.fillText('No data to display', width / 2, height / 2);
                  ctx.restore();
                }
                if (showTitle) drawSimpleTitle(`Daily round trips`, chartInstance);
              },
            },
            Annotation,
          ]}
        />
      </ChartDiv>
    </ChartStack>
  );
  return (
    <>
      {chart}
      <ChartActions
        datasetName="service-delivered"
        chartRef={ref}
        startDate={startDate}
        endDate={endDate}
        embed={embed}
      />
    </>
  );
};
