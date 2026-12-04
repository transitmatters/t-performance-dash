import { useMemo, useRef, useCallback } from 'react';
import type { RefObject } from 'react';
import Color from 'color';

import type { Chart, TooltipItem } from 'chart.js';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from '@chartjs-utils';
import { Bar as BarChart } from '@chartjs-components';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { getFormattedTimeString } from '../../../utils/time';
import { SERVICE_DAY_START_HOUR } from '../../../constants/time';
import type { HoverCardContent } from '../hoverCard/types';
import { ChartDiv } from '../ChartDiv';
import type { ByHourDataset, DisplayStyle, ValueAxis } from './types';
import { resolveStyle } from './styles';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface Props {
  style?: Partial<DisplayStyle>;
  data: ByHourDataset[];
  valueAxis: ValueAxis;
  /**
   * The values are trips per hour, so hovering also shows the headway they give in each direction.
   * Round trips are one trip each way; one-way trips count both directions together.
   */
  headways?: 'round-trips' | 'one-way-trips';
  /** The datasets are the same service on two dates, so hovering shows the change between them */
  compareDatasets?: boolean;
  /** Take the parent's height instead of a fixed one, as an embed does. */
  fill?: boolean;
  /** Receives the Chart.js chart, for saving it as a PNG. */
  chartRef?: RefObject<Chart<'bar'> | null>;
}

// Gradients and patterns have no CSS color string for the hover card to show.
const asColorString = (color: unknown) => (typeof color === 'string' ? color : undefined);

const allTimeLabels = ['AM', 'PM'].flatMap((label) =>
  Array.from({ length: 12 }, (_, i) => `${i === 0 ? 12 : i} ${label}`)
);

// Order hours by service day, so the trips after midnight come last
const toServiceDay = <T,>(hours: T[]): T[] => [
  ...hours.slice(SERVICE_DAY_START_HOUR),
  ...hours.slice(0, SERVICE_DAY_START_HOUR),
];

const toServiceDayWithoutEmptyHours = (
  datasets: ByHourDataset[]
): { data: ByHourDataset[]; timeLabels: string[] } => {
  const ordered = datasets.map((dataset) => ({ ...dataset, data: toServiceDay(dataset.data) }));
  const hasService = (hour: number) => ordered.some((dataset) => dataset.data[hour] !== 0);
  const hours = ordered[0].data.map((_, hour) => hour);
  const first = hours.findIndex(hasService);
  const last = hours.findLastIndex(hasService);
  if (first === -1) return { data: ordered, timeLabels: toServiceDay(allTimeLabels) };
  return {
    data: ordered.map((dataset) => ({ ...dataset, data: dataset.data.slice(first, last + 1) })),
    timeLabels: toServiceDay(allTimeLabels).slice(first, last + 1),
  };
};

export const ByHourHistogram = (props: Props) => {
  const {
    data: dataWithZeros,
    valueAxis,
    style: baseStyle = null,
    headways,
    compareDatasets = false,
    fill = false,
    chartRef,
  } = props;
  const { data, timeLabels } = useMemo(
    () => toServiceDayWithoutEmptyHours(dataWithZeros),
    [dataWithZeros]
  );
  const ownRef = useRef(null);
  const ref = chartRef ?? ownRef;
  const isMobile = !useBreakpoint('md');

  const hoverCard = useCallback(
    (items: TooltipItem<'bar'>[]): HoverCardContent => {
      const unit = valueAxis.tooltipItemLabel;
      const format = (value: number) => {
        const rounded = Number(value.toFixed(1));
        if (!unit) return `${rounded}`;
        return `${rounded} ${rounded === 1 ? unit.replace(/s$/, '') : unit}`;
      };
      const rows = items.map((item) => {
        const value = item.parsed.y ?? 0;
        return {
          label: item.dataset.label ?? '',
          value: format(value),
          detail:
            headways && value > 0
              ? `every ${getFormattedTimeString((headways === 'one-way-trips' ? 7200 : 3600) / value)}`
              : undefined,
          color: asColorString(item.dataset.backgroundColor),
          borderColor: asColorString(item.dataset.borderColor),
        };
      });
      const [before, after] = items.map((item) => item.parsed.y ?? 0);
      if (!compareDatasets || items.length !== 2 || !before) return { rows };
      const change = after - before;
      const sign = change < 0 ? '−' : '+';
      return {
        rows,
        badge: {
          tone: 'neutral',
          text:
            change === 0
              ? 'No change'
              : `${sign}${format(Math.abs(change))} (${sign}${Math.round(Math.abs((100 * change) / before))}%)`,
        },
      };
    },
    [headways, compareDatasets, valueAxis.tooltipItemLabel]
  );

  const chartData = useMemo(() => {
    return {
      labels: timeLabels,
      datasets: data.map((dataset) => {
        const style = resolveStyle([baseStyle, dataset.style ?? null]);
        return {
          tooltip: {},
          label: dataset.label,
          data: dataset.data,
          borderColor: style.color,
          borderWidth: style.borderWidth,
          backgroundColor: Color(style.color)
            .alpha(style.opacity ?? 0)
            .toString(),
        };
      }),
    };
  }, [data, baseStyle, timeLabels]);

  const chartOptions = useMemo(() => {
    return {
      scales: {
        x: {
          grid: {
            display: false,
          },
        },
        y: {
          title: {
            display: true,
            text: valueAxis.title,
          },
          beginAtZero: true,
          grid: {
            display: false,
          },
        },
      },
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'bottom' as const,
        },
        tooltip: {
          mode: 'index' as const,
          callbacks: { hoverCard },
        },
      },
    };
  }, [valueAxis.title, hoverCard]);

  return (
    <ChartDiv isMobile={isMobile} fill={fill}>
      <BarChart redraw ref={ref} data={chartData} options={chartOptions} />
    </ChartDiv>
  );
};
