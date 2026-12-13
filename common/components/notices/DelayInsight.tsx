import { useMemo } from 'react';
import dayjs from 'dayjs';
import type { SingleDayDataPoint, BenchmarkFieldKeys, MetricFieldKeys } from '../../types/charts';
import { PointFieldKeys } from '../../types/charts';
import { lineColorVar } from '../../styles/general';
import type { Line } from '../../types/lines';
import { useLineColorKey } from '../../utils/router';
import { PRETTY_DATE_FORMAT, TODAY_STRING, YESTERDAY_STRING } from '../../constants/dates';

/** Matches the chart legend's "25%+ off" band, so the callout and the plot agree. */
const BEHIND_SCHEDULE_RATIO = 1.25;

const TIME_WINDOWS = [
  { label: 'the morning peak', start: 6, end: 10 },
  { label: 'midday', start: 10, end: 15 },
  { label: 'the evening peak', start: 15, end: 19 },
  { label: 'the evening', start: 19, end: 24 },
  { label: 'the early morning', start: 0, end: 6 },
];

const windowFor = (hour: number) =>
  TIME_WINDOWS.find((window) => hour >= window.start && hour < window.end)?.label;

/** " today", " yesterday" or " on Mar 4, 2026", so the sentence names the day being shown. */
const dayPhrase = (date: string | undefined) => {
  if (!date) return '';
  if (date === TODAY_STRING) return ' today';
  if (date === YESTERDAY_STRING) return ' yesterday';
  return ` on ${dayjs(date).format(PRETTY_DATE_FORMAT)}`;
};

interface DelayInsightProps {
  data: SingleDayDataPoint[];
  metricField: MetricFieldKeys;
  benchmarkField: BenchmarkFieldKeys;
  /** The day the data is from (YYYY-MM-DD). */
  date?: string;
  /** What the reader is looking at, e.g. "Route 10". */
  subject?: string;
  line?: Line;
}

/**
 * A one-line read of the day, above the charts: how many trips ran well behind their benchmark and
 * when they clustered. Renders nothing when there is no benchmark data or nothing worth flagging.
 */
export const DelayInsight = ({
  data,
  metricField,
  benchmarkField,
  date,
  subject,
  line,
}: DelayInsightProps) => {
  const colorKey = useLineColorKey(line);
  const insight = useMemo(() => {
    const behind = data.filter((point) => {
      const benchmark = point[benchmarkField];
      const value = point[metricField];
      if (!benchmark || !value) return false;
      return value / benchmark > BEHIND_SCHEDULE_RATIO;
    });
    if (behind.length === 0) return undefined;

    const counts = new Map<string, number>();
    behind.forEach((point) => {
      const label = windowFor(dayjs(point[PointFieldKeys.depDt]).hour());
      if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
    });
    const [dominant] = [...counts.entries()].toSorted((a, b) => b[1] - a[1]);
    // Only name a window when it holds a real share of the delays.
    const concentrated = dominant && dominant[1] / behind.length >= 0.4 ? dominant[0] : undefined;
    return { count: behind.length, concentrated };
  }, [data, metricField, benchmarkField]);

  if (!insight) return null;

  const trips = insight.count === 1 ? 'trip' : 'trips';
  return (
    <div
      style={lineColorVar(colorKey)}
      className="flex flex-row items-center gap-x-2.5 rounded-md border border-(--line-color)/40 bg-(--line-color)/10 px-4 py-2.5"
    >
      <span
        aria-hidden
        className="flex size-4.5 shrink-0 items-center justify-center rounded-full bg-(--line-color) text-xs font-bold text-stone-900"
      >
        !
      </span>
      <span className="max-w-prose text-sm leading-snug text-stone-700">
        {subject ? `${subject} had ` : 'There were '}
        <span className="font-semibold tabular-nums">
          {insight.count} {trips}
        </span>{' '}
        more than 25% behind schedule{dayPhrase(date)}
        {insight.concentrated ? `, mostly during ${insight.concentrated}` : ''}.
      </span>
    </div>
  );
};
