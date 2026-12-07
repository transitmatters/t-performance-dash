import { useMemo, useRef } from 'react';
import { Line } from '@chartjs-components';

import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';
import Annotation from 'chartjs-plugin-annotation';
import type { AnnotationOptions, PartialEventContext } from 'chartjs-plugin-annotation';

import { useLinePage } from '../../common/hooks/usePageParams';
import { CHART_COLORS, COLORS } from '../../common/constants/colors';
import type { RidershipCount } from '../../common/types/dataPoints';
import { drawSimpleTitle } from '../../common/components/charts/Title';
import { HERO_LINE_WIDTH } from '../../common/utils/chartTheme';
import { hexWithAlpha } from '../../common/utils/general';
import { formatShare } from '../../common/utils/percent';
import type { ParamsType } from '../speed/constants/speeds';
import {
  flatRidershipMaximum,
  useRidershipBaseline,
  useRidershipBaselineWindow,
  useSeasonalRidershipMaximums,
} from '../../common/api/hooks/baselines';
import { useBreakpoint } from '../../common/hooks/useBreakpoint';
import { ChartStack } from '../../common/components/charts/ChartStack';
import { ChartActions } from '../../common/components/charts/ChartActions';
import { ChartDiv } from '../../common/components/charts/ChartDiv';
import { getNoDataSinceLatestAnnotation } from '../service/utils/graphUtils';
import { getMajorEventAnnotations, useMajorEvents } from '../../common/utils/majorEvents';
import { useOtherLineShutdowns } from '../shutdowns';
import { flatMaximumLegend, maximumRow } from './utils/utils';

interface RidershipGraphProps {
  data: RidershipCount[];
  config: ParamsType;
  startDate: string;
  endDate: string;
  showTitle?: boolean;
  serviceEnd?: string;
  serviceDateBlocks?: AnnotationOptions[];
  /** Charts one station's ridership, which has no historical maximum to compare against */
  stationName?: string;
}

export const RidershipGraph = ({
  data,
  config,
  startDate,
  endDate,
  showTitle = false,
  serviceEnd,
  serviceDateBlocks = [],
  stationName,
}: RidershipGraphProps) => {
  const {
    line,
    color: lineColor,
    linePath,
    busRoute,
    crRoute,
    ferryRoute,
    lineShort,
  } = useLinePage();
  const { tooltipFormat, unit, callbacks } = config;
  const isMobile = !useBreakpoint('md');
  const ref = useRef(null);
  const linePeak = useRidershipBaseline(line, busRoute, crRoute, ferryRoute);
  const linePeakWindow = useRidershipBaselineWindow(line, busRoute, crRoute, ferryRoute);
  const seasonal = useSeasonalRidershipMaximums(line, busRoute, crRoute, ferryRoute);
  const seasonalMaximumFor = stationName ? undefined : seasonal.maximumFor;
  const seasonalPending = !stationName && seasonal.isPending;
  const seasonalFailed = !stationName && seasonal.failed;
  const events = useMajorEvents(line, startDate, endDate);
  const otherShutdowns = useOtherLineShutdowns(lineShort, startDate, endDate);

  const chart = useMemo(() => {
    const labels = data.map((point) => point.date);
    // Each week against the most riders in the same week of past years, so December and holiday
    // weeks aren't measured against a fall peak (#938). Without it, the flat all-time maximum.
    const seasonalPeaks = seasonalMaximumFor
      ? data.map((point) => seasonalMaximumFor(point.date))
      : undefined;
    const peak = flatRidershipMaximum(linePeak, {
      isStation: Boolean(stationName),
      hasSeasonal: Boolean(seasonalPeaks) || seasonalPending,
    });
    const showFlatPeak = peak > 0;

    return (
      <ChartStack>
        <ChartDiv isMobile={isMobile}>
          <Line
            id={`ridership-${linePath}`}
            height={isMobile ? 200 : 240}
            ref={ref}
            redraw={true}
            data={{
              labels,
              datasets: [
                {
                  label: stationName ? `Fare validations at ${stationName}` : `Fare validations`,
                  borderColor: lineColor,
                  borderWidth: HERO_LINE_WIDTH,
                  backgroundColor: hexWithAlpha(lineColor, 0.8),
                  pointRadius: 0,
                  pointBorderWidth: 0,
                  fill: true,
                  pointHoverRadius: 6,
                  pointHoverBackgroundColor: lineColor,
                  data: data.map((datapoint) => datapoint.count),
                },

                ...(seasonalPeaks
                  ? [
                      {
                        label: 'Historical maximum for the time of year',
                        borderColor: CHART_COLORS.ANNOTATIONS,
                        backgroundColor: CHART_COLORS.ANNOTATIONS,
                        borderWidth: 2,
                        borderDash: [6, 6],
                        pointRadius: 0,
                        pointHoverRadius: 0,
                        pointBorderWidth: 0,
                        fill: false,
                        data: seasonalPeaks.map((max) => max?.value ?? null),
                      },
                    ]
                  : []),
                ...(showFlatPeak
                  ? [
                      {
                        // This null dataset produces the entry in the legend for the peak annotation.
                        label: flatMaximumLegend(peak, linePeakWindow),
                        backgroundColor: CHART_COLORS.ANNOTATIONS,
                        data: null,
                      },
                    ]
                  : []),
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
                      const item = items.find((tooltipItem) => tooltipItem.datasetIndex === 0);
                      const count = item?.parsed.y;
                      if (!item || !count) return null;
                      const seasonalPeak = seasonalPeaks?.[item.dataIndex];
                      return {
                        hero: {
                          value: count.toLocaleString('en-us'),
                          unit: 'fare validations',
                          color: lineColor,
                        },
                        meter: seasonalPeak
                          ? {
                              fraction: count / seasonalPeak.value,
                              label: `${formatShare(count / seasonalPeak.value)} of the maximum for ${seasonalPeak.season}`,
                              color: lineColor,
                            }
                          : showFlatPeak
                            ? {
                                fraction: count / peak,
                                label: `${formatShare(count / peak)} of historical maximum`,
                                color: lineColor,
                              }
                            : undefined,
                        // When the maximum was and how many, in the grey of its line on the chart
                        rows:
                          seasonalPeak || showFlatPeak
                            ? [
                                {
                                  ...maximumRow(seasonalPeak, peak, linePeakWindow),
                                  color: CHART_COLORS.ANNOTATIONS,
                                },
                              ]
                            : undefined,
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
                    ...(showFlatPeak
                      ? [
                          {
                            type: 'line' as const,
                            yMin: peak,
                            yMax: peak,
                            borderColor: CHART_COLORS.ANNOTATIONS,
                            // corresponds to null dataset index.
                            display: (ctx: PartialEventContext) => ctx.chart.isDatasetVisible(1),
                            borderWidth: 2,
                          },
                        ]
                      : []),
                    ...getNoDataSinceLatestAnnotation(
                      data.filter((point) => point.count !== null).map((point) => point.date),
                      // Past the axis the block would be cut off, rotated label and all.
                      serviceEnd && serviceEnd < endDate ? serviceEnd : endDate
                    ),
                    ...serviceDateBlocks,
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
                  },
                  title: {
                    display: true,
                    text: 'Fare validations',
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
        {showFlatPeak && seasonalFailed && (
          <p className="text-xs text-muted-foreground">
            The maximum for each time of year didn't load, so the chart shows the all-time maximum.
          </p>
        )}
        <ChartActions
          datasetName="ridership"
          chartRef={ref}
          csv={data}
          startDate={startDate}
          endDate={endDate}
        />
      </ChartStack>
    );
  }, [
    linePeak,
    linePeakWindow,
    seasonalMaximumFor,
    seasonalPending,
    seasonalFailed,
    stationName,
    lineColor,
    data,
    isMobile,
    linePath,
    showTitle,
    callbacks,
    startDate,
    endDate,
    events,
    otherShutdowns.annotations,
    unit,
    tooltipFormat,
    serviceEnd,
    serviceDateBlocks,
  ]);
  return chart;
};
