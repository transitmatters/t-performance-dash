import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { Chart, TooltipItem } from 'chart.js';
import { Line as LineChart } from '@chartjs-components';
import Annotation from 'chartjs-plugin-annotation';
import type { PartialEventContext } from 'chartjs-plugin-annotation';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import 'chartjs-adapter-date-fns';

import { enUS } from 'date-fns/locale';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  Filler,
  Title,
  Tooltip,
  Legend,
  BarElement,
  BarController,
  LineController,
} from '@chartjs-utils';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { ChartDiv } from '../ChartDiv';
import { annotationTooltip } from '../annotationTooltip';
import type { HoverCardContent } from '../hoverCard/types';
import { CHART_COLORS, COLORS } from '../../../constants/colors';
import { LABEL_FONT_SIZE } from '../../../constants/typography';

import type { MajorEvent } from '../../../constants/majorEvents';
import { getMajorEventAnnotations } from '../../../utils/majorEvents';
import type {
  AppliedDisplayStyle,
  Benchmark,
  Block,
  DataPoint,
  Dataset,
  DisplayStyle,
  GridOptions,
  LegendOptions,
  ProvidedTimeAxis,
  ResolvedTimeAxis,
  ValueAxis,
} from './types';
import {
  mergeAndApplyStyles,
  getFillProps,
  getGranularityForAgg,
  getDefaultTimeAxis,
} from './helpers';

ChartJS.register(
  BarController,
  BarElement,
  LineController,
  CategoryScale,
  TimeScale,
  LinearScale,
  PointElement,
  LineElement,
  Annotation,
  ChartDataLabels,
  Filler,
  Title,
  Tooltip,
  Legend
);

/** The Chart.js chart this draws: a line chart of `{ x: date or time, y: value }` points. */
type TimeSeriesChartJS = Chart<'line', { x: string; y: number | null }[]>;

interface Props<Data extends Dataset[]> {
  data: Data;
  benchmarks?: Benchmark[];
  blocks?: Block[];
  events?: MajorEvent[];
  legend?: LegendOptions;
  grid?: GridOptions;
  style?: Partial<DisplayStyle<Data[number]['data'][number]>>;
  timeAxis?: Partial<ProvidedTimeAxis>;
  valueAxis: ValueAxis;
  height?: number;
  /** Take the parent's height instead of a fixed one, as an embed does. */
  fill?: boolean;
  // Structured hover card content; without it the card is built from each style's tooltipLabel
  hoverCard?: (items: TooltipItem<'line'>[]) => HoverCardContent | null;
  /** Receives the Chart.js chart, for saving it as a PNG. */
  chartRef?: RefObject<TimeSeriesChartJS | null>;
}

export const TimeSeriesChart = <Data extends Dataset[]>(props: Props<Data>) => {
  const {
    data,
    style: globalStyle,
    timeAxis: providedTimeAxis = {},
    valueAxis,
    benchmarks = [],
    blocks = [],
    events = [],
    grid = { zIndex: 0 },
    legend = { visible: true },
    height,
    hoverCard,
    fill = false,
    chartRef,
  } = props;

  const isMobile = !useBreakpoint('md');

  const appliedStyles = useMemo(() => {
    const styles: Map<Dataset, AppliedDisplayStyle<DataPoint>> = new Map();
    data.forEach((dataset) => {
      const appliedStyle = mergeAndApplyStyles([globalStyle, dataset.style], dataset.data);
      styles.set(dataset, appliedStyle);
    });
    return styles;
  }, [data, globalStyle]);

  const hasBars = data.some((dataset) => appliedStyles.get(dataset)?.bar);

  const chartJsData = useMemo(() => {
    const datasets = data.map((dataset) => {
      const style = appliedStyles.get(dataset)!;
      const pointData = dataset.data.map((point) => ({
        x: 'date' in point ? point.date : point.time,
        y: point.value,
      }));
      const { color, width, pointRadius, pointHitRadius, stepped, tension, bar } = style;
      if (bar) {
        return {
          type: 'bar' as const,
          label: dataset.label,
          backgroundColor: color,
          borderColor: color,
          borderWidth: 0,
          data: pointData,
        };
      }
      return {
        label: dataset.label,
        borderColor: color,
        borderWidth: width,
        pointRadius: pointRadius,
        pointHitRadius: pointHitRadius,
        stepped,
        tension,
        data: pointData,
        pointBorderWidth: 0,
        pointHoverBorderWidth: 0,
        ...getFillProps(style),
      };
    });
    const noPoints: { x: string; y: number | null }[] = [];
    const benchmarkDummyDatasets = benchmarks.map((benchmark) => {
      const color = benchmark.color || CHART_COLORS.ANNOTATIONS;
      return {
        label: benchmark.label,
        backgroundColor: 'transparent',
        borderColor: color,
        data: noPoints,
      };
    });
    return { datasets: [...datasets, ...benchmarkDummyDatasets] };
  }, [data, benchmarks, appliedStyles]);

  const timeAxis = useMemo((): ResolvedTimeAxis => {
    const providedGranularity =
      'granularity' in providedTimeAxis
        ? providedTimeAxis.granularity
        : 'agg' in providedTimeAxis && providedTimeAxis.agg
          ? getGranularityForAgg(providedTimeAxis.agg)
          : null;
    return { ...getDefaultTimeAxis(providedGranularity ?? null), ...providedTimeAxis };
  }, [providedTimeAxis]);

  const scales = useMemo(() => {
    const { renderTickLabel } = valueAxis;
    const unit = timeAxis.axisUnit ?? timeAxis.granularity;
    const time = unit !== 'time' && {
      unit,
      tooltipFormat: timeAxis.tooltipFormat ?? timeAxis.format,
      displayFormats: {
        [unit]: timeAxis.format,
      },
    };

    return {
      x: {
        min: timeAxis.from,
        max: timeAxis.to,
        display: true,
        type: 'time' as const,
        // Keeps the first and last bars whole instead of cut off at the axis edges
        offset: hasBars,
        adapters: {
          date: {
            locale: enUS,
          },
        },
        ticks: {
          color: COLORS.design.subtitleGrey,
        },
        grid: {
          z: grid.zIndex,
        },
        ...(time ? { time } : {}),
      },
      y: {
        min: valueAxis.min,
        max: valueAxis.max,
        display: true,
        title: {
          display: !!valueAxis.label,
          text: valueAxis.label ?? '',
          color: COLORS.design.subtitleGrey,
        },
        ticks: {
          color: COLORS.design.subtitleGrey,
          callback: renderTickLabel
            ? (value: string | number) =>
                typeof value === 'number' ? renderTickLabel(value) : value
            : undefined,
        },
        grid: {
          z: grid.zIndex,
        },
      },
    };
  }, [timeAxis, valueAxis, grid.zIndex, hasBars]);

  const chartJsOptions = useMemo(() => {
    const benchmarkAnnotations = benchmarks.map((benchmark, index) => {
      const datasetIndex = data.length + index;
      const color = benchmark.color || CHART_COLORS.ANNOTATIONS;
      return {
        type: 'line' as const,
        yMin: benchmark.value,
        yMax: benchmark.value,
        borderColor: color,
        display: (ctx: PartialEventContext) => ctx.chart.isDatasetVisible(datasetIndex),
        borderWidth: 2,
        label: {
          display: Boolean(benchmark.goodSide),
          content: benchmark.label,
          position: 'start' as const,
          backgroundColor: 'transparent',
          color,
          font: { size: LABEL_FONT_SIZE, weight: 600 },
          // Just under the line, so it stays inside the plot when the target is the axis max
          yAdjust: 10,
        },
      };
    });
    const targetZoneAnnotations = benchmarks.flatMap((benchmark, index) => {
      if (!benchmark.goodSide) return [];
      const datasetIndex = data.length + index;
      return [
        {
          type: 'box' as const,
          ...(benchmark.goodSide === 'below'
            ? { yMax: benchmark.value }
            : { yMin: benchmark.value }),
          backgroundColor: CHART_COLORS.TARGET_ZONE,
          borderWidth: 0,
          drawTime: 'beforeDatasetsDraw' as const,
          display: (ctx: PartialEventContext) => ctx.chart.isDatasetVisible(datasetIndex),
        },
      ];
    });

    const blockAnnotations = blocks.map((block) => {
      const { from, to, fillColor, textColor, textStrokeColor, label, tooltip } = block;
      return {
        type: 'box' as const,
        xMin: from,
        xMax: to,
        backgroundColor: fillColor || CHART_COLORS.BLOCKS_SOLID,
        borderWidth: 0,
        label: {
          content: label ?? 'No data',
          rotation: -90,
          color: textColor || 'white',
          textStrokeColor,
          textStrokeWidth: textStrokeColor ? 3 : 0,
          display: label !== '',
        },
        ...(tooltip ? annotationTooltip(tooltip) : {}),
      };
    });

    return {
      scales,
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        intersect: false,
      },
      plugins: {
        datalabels: {
          display: false,
        },
        tooltip: {
          mode: 'index' as const,
          position: 'nearest' as const,
          callbacks: {
            hoverCard,
            title: (datasets: TooltipItem<'line'>[]) => {
              const { label } = datasets[0];
              if (timeAxis.granularity === 'week') {
                return `Week of ${label}`;
              }
              return label;
            },
            label: (context: TooltipItem<'line'>) => {
              const dataset = data[context.datasetIndex];
              const style = appliedStyles.get(dataset)!;
              const point = dataset.data[context.dataIndex];
              if (style.tooltipLabel) {
                return style.tooltipLabel(point, context);
              }
              return `${dataset.label}: ${point.value}`;
            },
          },
        },
        legend: {
          display: legend.visible,
          position: legend.position ?? ('bottom' as const),
          align: legend.align ?? ('center' as const),
          labels: {
            boxWidth: 15,
          },
        },
        annotation: {
          annotations: [
            ...targetZoneAnnotations,
            ...benchmarkAnnotations,
            ...blockAnnotations,
            ...getMajorEventAnnotations(events),
          ],
        },
      },
    };
  }, [
    scales,
    data,
    benchmarks,
    blocks,
    events,
    timeAxis.granularity,
    legend.align,
    legend.position,
    legend.visible,
    appliedStyles,
    hoverCard,
  ]);

  const chartJsPlugins = useMemo(() => {
    return [Annotation];
  }, []);

  const chart = useMemo(() => {
    return (
      <LineChart
        redraw
        ref={chartRef}
        height={height ?? (isMobile ? 200 : 240)}
        data={chartJsData}
        options={chartJsOptions}
        plugins={chartJsPlugins}
      />
    );
  }, [height, isMobile, chartJsData, chartJsOptions, chartJsPlugins, chartRef]);

  return (
    <ChartDiv isMobile={isMobile} fill={fill}>
      {chart}
    </ChartDiv>
  );
};
