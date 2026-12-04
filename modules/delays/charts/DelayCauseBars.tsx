import { useCallback, useRef, useState } from 'react';
import { Chart } from '@chartjs-utils';
import { Bar } from '@chartjs-components';

import { useLinePage } from '../../../common/hooks/usePageParams';
import { useChartTheme } from '../../../common/utils/chartTheme';
import { formatShare } from '../../../common/utils/percent';
import { watermarkSize } from '../../../common/constants/charts';
import { useBreakpoint } from '../../../common/hooks/useBreakpoint';
import { ChartStack } from '../../../common/components/charts/ChartStack';
import { ChartActions } from '../../../common/components/charts/ChartActions';
import { DelaysEmbedButton } from '../DelaysEmbedButton';
import { delayMeasure, formatDelay } from '../format';
import type { DelayReasonKey } from '../constants/reasons';
import { reasonFill } from '../constants/reasons';
import type { DelayRow } from '../reasonSeries';
import { causeRows } from '../reasonSeries';

interface DelayCauseBarsProps {
  data: Pick<DelayRow, DelayReasonKey | 'delay_alert_minutes' | 'stated_by_cause'>[];
  startDate: string;
  endDate: string;
  focus: DelayReasonKey | null;
  /** Clicking a cause highlights it in the charts below. An embed has no charts below, so leaves it out. */
  onFocus?: (key: DelayReasonKey | null) => void;
  /** Fill the parent's height and leave out the buttons, as an embed does. */
  fill?: boolean;
}

const ROW_HEIGHT = 36;
// A row whose name wraps to three lines, on the narrowest phones
const TALL_ROW_HEIGHT = 48;
const LABEL_FONT_SIZE = 12;
const LABEL_OFFSET = 6;

let measureContext: CanvasRenderingContext2D | null = null;
const labelWidth = (text: string) => {
  measureContext ??= document.createElement('canvas').getContext('2d');
  if (!measureContext) return text.length * LABEL_FONT_SIZE * 0.6;
  measureContext.font = `${LABEL_FONT_SIZE}px ${Chart.defaults.font.family}`;
  return measureContext.measureText(text).width;
};

/** A cause name on as few lines as fit in `room`, breaking between words. */
const fitLabel = (text: string, room: number): string | string[] => {
  if (labelWidth(text) <= room) return text;
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last && labelWidth(`${last} ${word}`) <= room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
};

// Room Chart.js keeps between a y-axis label and the plot, with some to spare
const TICK_GAP = 8;

export const DelayCauseBars = ({
  data,
  startDate,
  endDate,
  focus,
  onFocus,
  fill = false,
}: DelayCauseBarsProps) => {
  const { line, linePath } = useLinePage();
  const ref = useRef(null);
  // The width the chart is drawn at, to know how many lines its longest name will take. A ref
  // callback, since the box only exists once there are causes to show.
  const [boxWidth, setBoxWidth] = useState<number>();
  const observeBox = useCallback((box: HTMLDivElement | null) => {
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const chartTheme = useChartTheme();
  const isMobile = !useBreakpoint('md');
  const rows = causeRows(data, line);

  if (!rows.length) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        No delay alerts in this date range.
      </p>
    );
  }

  const valueLabel = (index: number) =>
    `${formatDelay(rows[index].total)} · ${formatShare(rows[index].share)}`;

  // Commuter Rail rows only have the announced delay, so there's nothing to compare
  const isActual = data.some((point) => point.delay_alert_minutes != null);

  const hoverCard = (index: number) => {
    const { key, label, color, total, share } = rows[index];
    const announced = data.reduce((sum, point) => sum + point.stated_by_cause[key], 0);
    return {
      title: label,
      hero: {
        value: formatDelay(total),
        caption: delayMeasure(isActual),
        color,
      },
      rows: [
        ...(isActual ? [{ label: "MBTA's estimate", value: formatDelay(announced) }] : []),
        { label: 'Share of all delay time', value: formatShare(share) },
      ],
      notes: onFocus
        ? [
            key === focus
              ? 'Click to clear the highlight'
              : 'Click to highlight it in the charts below',
          ]
        : [],
    };
  };

  // Only labels on the longest bars reach the right edge. Near-ties count too, since a slightly
  // shorter bar can have a wider label ("120h 35m" vs "291h"). Rows are sorted longest first.
  const nearLongest = rows.filter((row) => row.total >= rows[0].total * 0.8);
  const widestLabel = Math.max(...nearLongest.map((_, index) => labelWidth(valueLabel(index))));
  const labelRoom = Math.ceil(widestLabel) + LABEL_OFFSET + 2;
  // Chart.js gives the y-axis at most half the width left beside the value labels
  const nameRoom = (width: number) => (width - labelRoom) / 2 - TICK_GAP;
  const mostLines = boxWidth
    ? Math.max(...rows.map((row) => [fitLabel(row.label, nameRoom(boxWidth))].flat().length))
    : 1;
  const rowHeight = mostLines > 2 ? TALL_ROW_HEIGHT : ROW_HEIGHT;
  // The watermark sits in a strip under the bars, clear of every value label
  const watermarkRoom = Math.ceil(watermarkSize(isMobile).height) + 6;

  const pick = (index: number) => {
    const { key } = rows[index];
    onFocus?.(key === focus ? null : key);
  };

  return (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <div
        ref={observeBox}
        className={fill ? 'relative min-h-0 w-full flex-1' : 'w-full'}
        style={fill ? undefined : { height: rows.length * rowHeight + 16 + watermarkRoom }}
      >
        <Bar
          id={`delayCauses-${linePath}`}
          role="img"
          aria-label={rows.map((row, index) => `${row.label}: ${valueLabel(index)}`).join('. ')}
          ref={ref}
          data={{
            labels: rows.map((row) => row.label),
            datasets: [
              {
                label: delayMeasure(isActual),
                data: rows.map((row) => row.total),
                backgroundColor: rows.map((row) =>
                  reasonFill(row.key, focus && row.key !== focus ? 0.3 : 1)
                ),
                borderRadius: 2,
                barPercentage: 0.75,
                categoryPercentage: 1,
              },
            ],
          }}
          options={{
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: labelRoom, bottom: watermarkRoom } },
            onClick: (_event, elements) => {
              if (elements.length) pick(elements[0].index);
            },
            onHover: (_event, elements, chart) => {
              chart.canvas.style.cursor = onFocus && elements.length ? 'pointer' : 'default';
            },
            plugins: {
              watermark: { placement: 'below' },
              legend: { display: false },
              tooltip: {
                callbacks: {
                  hoverCard: (items) => (items.length ? hoverCard(items[0].dataIndex) : null),
                },
              },
              datalabels: {
                display: true,
                anchor: 'end',
                align: 'end',
                offset: LABEL_OFFSET,
                padding: 0,
                clip: false,
                color: chartTheme.tick,
                font: { size: LABEL_FONT_SIZE },
                formatter: (_value, context) => valueLabel(context.dataIndex),
              },
            },
            scales: {
              x: { display: false, min: 0 },
              y: {
                grid: { display: false },
                border: { display: false },
                ticks: {
                  color: chartTheme.tick,
                  font: { size: LABEL_FONT_SIZE },
                  // Every bar keeps its name, even when wrapped names crowd each other on a narrow phone
                  autoSkip: false,
                  // Chart.js draws a name wider than the axis off the canvas, so on a phone it wraps
                  callback(_value, index) {
                    return fitLabel(rows[index]?.label ?? '', nameRoom(this.chart.width));
                  },
                },
              },
            },
          }}
        />
      </div>
      {onFocus && (
        <ul className="sr-only flex flex-wrap gap-2 text-sm focus-within:not-sr-only">
          {rows.map((row) => (
            <li key={row.key}>
              <button
                type="button"
                aria-pressed={focus === row.key}
                onClick={() => onFocus(focus === row.key ? null : row.key)}
              >
                Highlight {row.label} in the charts below
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-row flex-wrap items-center gap-x-4 gap-y-1">
        {onFocus && (
          <p className="text-xs text-muted-foreground">
            Click a cause to see it in the charts below.
          </p>
        )}
        <ChartActions
          className="ml-auto"
          datasetName="delay-causes"
          chartRef={ref}
          startDate={startDate}
          endDate={endDate}
          embed={<DelaysEmbedButton chart="causes" />}
        />
      </div>
    </ChartStack>
  );
};
