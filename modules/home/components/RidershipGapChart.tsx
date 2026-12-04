import { Line } from '@chartjs-components';
import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';
import dayjs from 'dayjs';
import type { Chart, Plugin } from 'chart.js';
import { useBreakpoint } from '../../../common/hooks/useBreakpoint';
import { HERO_LINE_WIDTH, useChartTheme } from '../../../common/utils/chartTheme';
import { hexWithAlpha } from '../../../common/utils/general';
import { formatChange } from '../format';
import type { RidershipWeek } from '../ridershipHero';

export interface GapColors {
  /** This year's line, in the headline's color. */
  line: string;
  /** The gap where this year is ahead of last year, and where it's behind. */
  above: string;
  below: string;
}

const REVEAL_MS = 1400;

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const revealStart = new WeakMap<Chart, number>();
const clipped = new WeakSet<Chart>();

/** How far the reveal has wiped across, eased to slow into the latest weeks. */
const revealed = (chart: Chart) => {
  const start = revealStart.get(chart);
  if (start === undefined) return 1;
  const t = Math.min((performance.now() - start) / REVEAL_MS, 1);
  return 1 - (1 - t) ** 3;
};

/**
 * Wipes the plot in from the left, once, both years and the gap between them together. The chart
 * is drawn finished from the start and only the clip moves, so the shaded gap never stretches
 * between two half-drawn lines.
 */
const revealPlugin: Plugin<'line'> = {
  id: 'ridershipReveal',
  afterInit: (chart) => {
    if (prefersReducedMotion()) return;
    revealStart.set(chart, performance.now());
    const frame = () => {
      // Gone if the chart was destroyed mid-reveal.
      if (!chart.ctx) return;
      chart.draw();
      if (revealed(chart) < 1) requestAnimationFrame(frame);
      else revealStart.delete(chart);
    };
    requestAnimationFrame(frame);
  },
  beforeDatasetsDraw: (chart) => {
    const progress = revealed(chart);
    if (progress >= 1) return;
    const { left, top, width, height } = chart.chartArea;
    chart.ctx.save();
    chart.ctx.beginPath();
    // Past the plot's edges, so the line's own width isn't shaved off.
    chart.ctx.rect(left - 4, top - 8, (width + 8) * progress, height + 16);
    chart.ctx.clip();
    clipped.add(chart);
  },
  afterDatasetsDraw: (chart) => {
    if (clipped.delete(chart)) chart.ctx.restore();
  },
};

/** Names each line at its right end in its own color, in place of a legend, once it's drawn in. */
const endLabelsPlugin: Plugin<'line'> = {
  id: 'ridershipEndLabels',
  afterDatasetsDraw: (chart) => {
    if (revealed(chart) < 1) return;
    const ends = [0, 1].map((i) => chart.getDatasetMeta(i).data.at(-1));
    if (!ends[0] || !ends[1]) return;
    // Pushed apart when the two years end close together, the higher line's label on top.
    const [y0, y1] = [ends[0].y, ends[1].y];
    const mid = (y0 + y1) / 2;
    const gap = Math.max(Math.abs(y0 - y1), 16) / 2;
    const ys = y0 <= y1 ? [mid - gap, mid + gap] : [mid + gap, mid - gap];
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    chart.data.datasets.slice(0, 2).forEach((dataset, i) => {
      ctx.fillStyle = typeof dataset.borderColor === 'string' ? dataset.borderColor : '#737373';
      ctx.fillText(dataset.label ?? '', (ends[i]?.x ?? 0) + 8, ys[i]);
    });
    ctx.restore();
  },
};

/**
 * This year's weekly riders over last year's, with the gap between them shaded: one color where
 * more people rode, another where fewer did.
 */
export const RidershipGapChart = ({
  weeks,
  colors,
  label,
}: {
  weeks: RidershipWeek[];
  colors: GapColors;
  label: string;
}) => {
  const theme = useChartTheme();
  const isMobile = !useBreakpoint('md');

  return (
    <div className={isMobile ? 'h-52' : 'h-64'}>
      <Line
        role="img"
        aria-label={label}
        data={{
          labels: weeks.map((week) => week.date),
          datasets: [
            {
              label: 'This year',
              data: weeks.map((week) => week.riders),
              borderColor: colors.line,
              borderWidth: HERO_LINE_WIDTH,
              cubicInterpolationMode: 'monotone',
              pointRadius: 0,
              pointHoverRadius: 5,
              pointHoverBackgroundColor: colors.line,
              fill: {
                target: 1,
                above: hexWithAlpha(colors.above, 0.22),
                below: hexWithAlpha(colors.below, 0.4),
              },
            },
            {
              label: 'Last year',
              data: weeks.map((week) => week.lastYear),
              borderColor: theme.tick,
              borderWidth: 1.5,
              cubicInterpolationMode: 'monotone',
              pointRadius: 0,
              pointHoverRadius: 4,
              pointHoverBackgroundColor: theme.tick,
              fill: false,
            },
          ],
        }}
        options={{
          animation: false,
          responsive: true,
          maintainAspectRatio: false,
          // Room on the right for the line labels, and below for the wordmark (`watermarkSize`).
          layout: { padding: { right: 72, top: 8, bottom: 21 } },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            // Under the plot: this year's line runs through the top-right corner.
            watermark: { placement: 'below' },
            tooltip: {
              callbacks: {
                hoverCard: (items) => {
                  const week = weeks[items[0]?.dataIndex ?? -1];
                  if (!week) return null;
                  return {
                    title: `Week of ${dayjs(week.date).format('MMM D, YYYY')}`,
                    hero: {
                      value: week.riders.toLocaleString('en-US'),
                      unit: 'riders a weekday',
                      color: colors.line,
                    },
                    rows: [
                      { label: 'A year earlier', value: week.lastYear.toLocaleString('en-US') },
                      { label: 'Change', value: formatChange(week.riders / week.lastYear - 1) },
                    ],
                  };
                },
              },
            },
          },
          scales: {
            x: {
              type: 'time',
              time: { unit: 'month', displayFormats: { month: 'MMM' } },
              adapters: { date: { locale: enUS } },
              grid: { display: false },
              border: { color: theme.axisBorder },
              ticks: { color: theme.tick, maxRotation: 0, autoSkipPadding: 12 },
            },
            y: {
              grid: { color: theme.grid },
              border: { display: false },
              ticks: {
                color: theme.tick,
                maxTicksLimit: 4,
                callback: (value) => `${Math.round(Number(value) / 1000)}K`,
              },
            },
          },
        }}
        plugins={[revealPlugin, endLabelsPlugin]}
      />
    </div>
  );
};
