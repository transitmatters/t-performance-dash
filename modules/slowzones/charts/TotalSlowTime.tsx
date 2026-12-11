import { useRef } from 'react';

import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import duration from 'dayjs/plugin/duration';
import { Line } from '@chartjs-components';
import { Chart } from '@chartjs-utils';
import type { LegendItem } from '@chartjs-utils';
import { COLORS, LINE_COLORS } from '../../../common/constants/colors';
import type { DayDelayTotals } from '../../../common/types/dataPoints';
import type { LineShort, Line as TrainLine } from '../../../common/types/lines';
import { SUBWAY_LINES } from '../../../common/types/lines';
import { drawSimpleTitle } from '../../../common/components/charts/Title';
import {
  getDayDelayTotal,
  getTimeUnitSlowzones,
  toChartDateBound,
} from '../../../common/utils/slowZoneUtils';
import { useBreakpoint } from '../../../common/hooks/useBreakpoint';
import { ChartStack } from '../../../common/components/charts/ChartStack';
import { ChartDiv } from '../../../common/components/charts/ChartDiv';
import { getFormattedTimeString } from '../../../common/utils/time';
import type { SlowZonesEmbedLine } from '../embed';
import { TotalSlowTimeActions } from '../TotalSlowTimeActions';
import { getMajorEventAnnotations, useMajorEvents } from '../../../common/utils/majorEvents';
import { useOtherLineShutdowns } from '../../shutdowns';

dayjs.extend(utc);
dayjs.extend(duration);

/** A dataset's line dash, as set in its config. */
const getDatasetDash = (chart: Chart, index: number | undefined): number[] => {
  const dataset = index === undefined ? undefined : chart.data.datasets[index];
  const dash = dataset && 'borderDash' in dataset ? dataset.borderDash : undefined;
  return Array.isArray(dash) ? dash.filter((n) => typeof n === 'number') : [];
};

/**
 * Legend items drawn as short lines in each dataset's own dash. With `usePointStyle`, Chart.js
 * styles the legend from the first point, which has no dash, so a dashed line reads as solid.
 */
const lineLegendLabels = (chart: Chart): LegendItem[] =>
  Chart.defaults.plugins.legend.labels
    .generateLabels(chart)
    .map((item) => ({ ...item, lineDash: getDatasetDash(chart, item.datasetIndex), lineWidth: 2 }));

interface TotalSlowTimeProps {
  // Data is always all data. We filter it by adjusting the X axis of the graph.
  data: DayDelayTotals[];
  startDateUTC: dayjs.Dayjs;
  endDateUTC: dayjs.Dayjs;
  lineShort?: LineShort;
  line?: TrainLine;
  showTitle: boolean;
  /** Fill the parent's height instead of the fixed card height, as the embed does. */
  fill?: boolean;
  /** Shows the PNG and embed buttons under the chart, embedding this line's chart. */
  embedLine?: SlowZonesEmbedLine;
}

export const TotalSlowTime = ({
  data,
  startDateUTC,
  endDateUTC,
  lineShort,
  line,
  showTitle,
  fill = false,
  embedLine,
}: TotalSlowTimeProps) => {
  const ref = useRef(null);
  const isMobile = !useBreakpoint('md');
  const labels = data.map((item) => dayjs.utc(item.date).format('YYYY-MM-DD'));
  const unit = getTimeUnitSlowzones(startDateUTC, endDateUTC);
  const isLinePage = line !== undefined && lineShort !== undefined;
  const events = useMajorEvents(
    isLinePage ? line : SUBWAY_LINES,
    startDateUTC?.format('YYYY-MM-DD'),
    endDateUTC?.format('YYYY-MM-DD')
  );
  const otherShutdowns = useOtherLineShutdowns(
    lineShort,
    startDateUTC?.format('YYYY-MM-DD'),
    endDateUTC?.format('YYYY-MM-DD')
  );

  const datasets = isLinePage
    ? [
        {
          label: `${lineShort} Line`,
          data: data?.map((d) => ((getDayDelayTotal(d, lineShort) ?? NaN) / 60).toFixed(2)),
          borderColor: LINE_COLORS[line],
          backgroundColor: LINE_COLORS[line],
          pointRadius: 0,
          tension: 0.1,
        },
      ]
    : [
        {
          label: `Red Line`,
          data: data?.map((d) => (d['Red'] / 60).toFixed(2)),
          borderColor: LINE_COLORS['line-red'],
          backgroundColor: LINE_COLORS['line-red'],
          pointRadius: 0,
          tension: 0.1,
        },
        {
          label: `Orange Line`,
          data: data?.map((d) => (d['Orange'] / 60).toFixed(2)),
          borderColor: LINE_COLORS['line-orange'],
          backgroundColor: LINE_COLORS['line-orange'],
          pointRadius: 0,
          tension: 0.1,
        },
        {
          label: `Blue Line`,
          data: data?.map((d) => (d['Blue'] / 60).toFixed(2)),
          borderColor: LINE_COLORS['line-blue'],
          backgroundColor: LINE_COLORS['line-blue'],
          pointRadius: 0,
          tension: 0.1,
        },
        {
          label: `Green Line`,
          data: data?.map((d) => (d['Green'] / 60).toFixed(2)),
          borderColor: LINE_COLORS['line-green'],
          backgroundColor: LINE_COLORS['line-green'],
          pointRadius: 0,
          tension: 0.1,
        },
        {
          label: `Mattapan Line`,
          data: data?.map((d) => (d['Mattapan'] / 60).toFixed(2)),
          borderColor: LINE_COLORS['line-mattapan'],
          backgroundColor: LINE_COLORS['line-mattapan'],
          // Mattapan shares the Red Line's color, so it's dashed to tell the two apart
          borderDash: [6, 4],
          pointRadius: 0,
          tension: 0.1,
        },
      ];
  return (
    <ChartStack className={fill ? 'h-full' : undefined}>
      <ChartDiv isMobile={isMobile} fill={fill}>
        <Line
          ref={ref}
          id={`total-slow-time${line !== undefined ? `-${lineShort}` : ''}`}
          height={isMobile ? 200 : 240}
          data={{
            labels,
            datasets: datasets,
          }}
          options={{
            maintainAspectRatio: false,
            elements: {
              point: {
                radius: 6,
                hitRadius: 6,
                hoverRadius: 6,
              },
            },
            responsive: true,
            layout: {
              padding: {
                top: showTitle ? 25 : 0,
              },
            },
            scales: {
              y: {
                display: true,
                min: 0,
                ticks: {
                  color: COLORS.design.subtitleGrey,
                },
                title: {
                  display: true,
                  text: 'Minutes',
                  color: COLORS.design.subtitleGrey,
                },
              },
              x: {
                type: 'time',

                min: toChartDateBound(startDateUTC),
                max: toChartDateBound(endDateUTC),
                ticks: {
                  color: COLORS.design.subtitleGrey,
                },
                time: {
                  unit: unit,
                  displayFormats: {
                    month: 'MMM',
                  },
                },
                adapters: {
                  date: {
                    locale: enUS,
                  },
                },
                display: true,
              },
            },
            plugins: {
              tooltip: {
                intersect: false,
                mode: 'index',
                position: 'nearest',
                callbacks: {
                  title: (tooltipItems) => {
                    return tooltipItems[0].label.split(',').slice(0, 2).join(',');
                  },
                  label: (tooltipItem) => {
                    return `${
                      !isLinePage ? `${tooltipItem.dataset.label} slow time:` : 'Total slow time:'
                    } ${getFormattedTimeString(tooltipItem.parsed.y ?? 0, 'minutes')}`;
                  },
                },
              },
              title: {
                // empty title to set font and leave room for drawTitle fn
                display: showTitle,
                text: '',
              },
              // The system view draws every line at once, so name them rather than rely on color
              legend: {
                display: !isLinePage,
                position: 'bottom',
                labels: {
                  usePointStyle: true,
                  pointStyle: 'line',
                  // Long enough to show Mattapan's dash next to the solid Red Line
                  pointStyleWidth: 24,
                  generateLabels: lineLegendLabels,
                },
              },
              annotation: {
                annotations: [...getMajorEventAnnotations(events), ...otherShutdowns.annotations],
              },
            },
          }}
          plugins={[
            {
              id: 'customTitle',
              afterDraw: (chart) => {
                if (showTitle) drawSimpleTitle(`Total slow time`, chart);
              },
            },
          ]}
        />
      </ChartDiv>
      {embedLine && (
        <TotalSlowTimeActions
          chartRef={ref}
          line={embedLine}
          startDate={startDateUTC.format('YYYY-MM-DD')}
          endDate={endDateUTC.format('YYYY-MM-DD')}
        />
      )}
    </ChartStack>
  );
};
