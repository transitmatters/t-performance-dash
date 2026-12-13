import type { Line } from '../../common/types/lines';
import { formatShare } from '../../common/utils/percent';
import { REASON_BY_KEY, reasonLabel } from '../delays/constants/reasons';
import { NEGLIGIBLE_POINTS, NEGLIGIBLE_TREND } from './config';
import type { Cell, Direction, Status, Unit } from './types';

const round = (value: number, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

// Cut-offs test the rounded figure, so 999.96 reads "1k" rather than "1000".
export const formatNumber = (value: number) =>
  value >= 10_000
    ? `${round(value / 1000)}k`
    : Math.round(value) >= 1000
      ? `${round(value / 1000, 1)}k`
      : `${round(value, value >= 100 ? 0 : 1)}`;

// oxlint-disable-next-line typescript/consistent-return -- exhaustive switch; tsc rejects a missed case
export const formatValue = (value: number | null, unit: Unit | 'minutes'): string => {
  if (value === null || !Number.isFinite(value)) return '—';
  switch (unit) {
    case 'pct':
      return formatShare(value);
    case 'mph':
      return `${round(value, 1)} mph`;
    case 'seconds':
      return Math.round(value) >= 90 ? `${round(value / 60, 1)} min` : `${Math.round(value)} s`;
    case 'minutes':
      return Math.round(value) >= 90
        ? `${round(value / 60, 1)} hr`
        : `${round(value, value < 10 ? 1 : 0)} min`;
    case 'years':
      return `${Math.round(value)} yr`;
    case 'count':
      return formatNumber(value);
  }
};

/** A fraction as whole percent, halves rounded away from zero so +0.5% and −0.5% match. */
export const roundedPercent = (value: number) =>
  Math.sign(value) * Math.round(Math.abs(value) * 100);

/** A change as "+6%" or "−4%". */
export const formatChange = (value: number) => {
  const rounded = roundedPercent(value);
  return rounded > 0 ? `+${rounded}%` : rounded < 0 ? `−${-rounded}%` : '0%';
};

/** The figure shown on a stop; `withUnit` adds the count's label (trips/day) for the detail. */
export const formatCell = (cell: Cell, withUnit = false) => {
  if (cell.status === 'na') return 'n/a';
  // Not enough data to score: a dash on the board, like any other missing figure. The popover
  // still shows what was measured.
  if (cell.status === 'insufficient' && !withUnit) return '—';
  if (cell.value === null || !Number.isFinite(cell.value)) return '—';
  if (cell.metric === 'ridership') return formatChange(cell.value);
  // A share whatever unit the cell carries, so a tenth under 10% tells lines apart.
  if (cell.metric === 'dropped') return formatShare(cell.value);
  const text = formatValue(cell.value, cell.unit);
  return withUnit && cell.unit === 'count' && cell.unitLabel && text !== '—'
    ? `${text} ${cell.unitLabel}`
    : text;
};

/** "▲ 5% last 2 weeks vs 12", or points when comparing shares a year apart. */
export const formatTrend = (cell: Pick<Cell, 'trend' | 'trendBasis'>) => {
  if (cell.trend === null || cell.trend === undefined || !Number.isFinite(cell.trend)) return null;
  // Shares a year apart (dropped trips) move by fractions of a point.
  const rounded = round(cell.trend * 100, cell.trendBasis === 'yearAgo' ? 1 : 0);
  const arrow = rounded > 0 ? '▲ ' : rounded < 0 ? '▼ ' : '';
  const amount = Math.abs(rounded);
  return cell.trendBasis === 'yearAgo'
    ? `${arrow}${amount} pts vs a year ago`
    : `${arrow}${amount}% last 2 weeks vs 12`;
};

const formatThreshold = (value: number, unit: Unit, metric?: Cell['metric']) =>
  metric === 'dropped' || unit === 'pct'
    ? formatShare(value)
    : unit === 'seconds'
      ? `${value} s`
      : `${value} yr`;

type JudgedBy = Pick<Cell, 'thresholds' | 'direction' | 'scoreUnit'> & { metric?: Cell['metric'] };

/** `{ win: "Win ≥100%", good: "Good ≥92%" }`, or undefined for a cell that isn't judged. */
export const thresholdLabels = ({ thresholds, direction, scoreUnit, metric }: JudgedBy) => {
  if (!thresholds || !direction || !scoreUnit) return undefined;
  const op = direction === 'higher' ? '≥' : '≤';
  const [win, good] = thresholds;
  return {
    win: `Win ${op}${formatThreshold(win, scoreUnit, metric)}`,
    good: `Good ${op}${formatThreshold(good, scoreUnit, metric)}`,
  };
};

/** "Win ≥100% · Good ≥92%", or undefined for a cell that isn't judged. */
export const formatThresholds = (cell: JudgedBy) => {
  const labels = thresholdLabels(cell);
  return labels && `${labels.win} · ${labels.good}`;
};

/** The top delay cause as the Delays page names it, or undefined without one it knows. */
export const topCauseLabel = ({ topCause }: Pick<Cell, 'topCause'>, line: Line) => {
  const reason = topCause && REASON_BY_KEY[topCause.cause];
  return reason ? reasonLabel(reason, line) : undefined;
};

export type TrendSentiment = 'good' | 'bad' | 'flat';

export const trendSentiment = (
  trend: number | null,
  direction: Direction,
  trendBasis?: Cell['trendBasis']
): TrendSentiment => {
  const negligible = trendBasis === 'yearAgo' ? NEGLIGIBLE_POINTS : NEGLIGIBLE_TREND;
  if (trend === null || Math.abs(trend) < negligible) return 'flat';
  return trend > 0 === (direction === 'higher') ? 'good' : 'bad';
};

export const STATUS_TONE: Record<Status, string> = {
  win: 'text-green-700 dark:text-green-400',
  good: 'text-green-700 dark:text-green-400',
  room: 'text-amber-700 dark:text-amber-400',
  // Not `text-destructive`: that red falls short of 4.5:1 on the stone ground.
  problem: 'text-red-700 dark:text-red-400',
  insufficient: 'text-muted-foreground',
  na: 'text-muted-foreground',
  unscored: 'text-muted-foreground',
};
