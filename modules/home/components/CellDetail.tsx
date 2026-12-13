import { ArrowRight } from 'lucide-react';
import { Link } from '../../../common/components/general/Link';
import { glossaryHref } from '../../../common/constants/glossary';
import { cn } from '../../../common/utils/cn';
import { METRICS, UNSCORED_METRICS } from '../config';
import { STATUS_LABELS } from '../copy';
import {
  formatCell,
  formatThresholds,
  formatTrend,
  formatValue,
  STATUS_TONE,
  topCauseLabel,
  trendSentiment,
} from '../format';
import type { Cell, CellPart, Row, Status } from '../types';
import { CutoffMeter } from './CutoffMeter';
import { StatusNode } from './StatusNode';

interface CellDetailProps {
  row: Row;
  cell: Cell;
}

/** Statuses a cut-off decided, so the cut-offs are worth drawing. */
const JUDGED: Status[] = ['win', 'good', 'room', 'problem'];

const SENTIMENT_TONE = {
  good: 'text-green-700 dark:text-green-400',
  bad: 'text-red-700 dark:text-red-400',
  flat: undefined,
};

/** One measure behind a combined cell, on a single line. */
const PartRow = ({ part }: { part: CellPart }) => (
  <li className="flex items-center gap-1.5">
    <span className="text-primary">
      <StatusNode status={part.status} className="size-3.5" />
    </span>
    <span>{part.label}</span>
    <span className="ml-auto font-medium tabular-nums">
      {formatValue(part.score, part.scoreUnit)}
      {part.unitLabel && part.score !== null && ` ${part.unitLabel}`}
    </span>
    {STATUS_LABELS[part.status] && (
      <span className={STATUS_TONE[part.status]}>{STATUS_LABELS[part.status]}</span>
    )}
  </li>
);

/**
 * A quick read of one stop: the figure and its verdict, where it sits against the cut-offs, and
 * anything odd about this line's number. How the measure works lives in the glossary.
 */
export const CellDetail = ({ row, cell }: CellDetailProps) => {
  const method = METRICS[cell.metric];
  const unscored = UNSCORED_METRICS.includes(cell.metric);
  const trend = formatTrend(cell);
  const sentiment = cell.direction
    ? trendSentiment(cell.trend, cell.direction, cell.trendBasis)
    : 'flat';
  const topCause = topCauseLabel(cell, row.line);
  const parts = cell.parts ?? [];
  // A cell that isn't measured has a note saying why, which says the status too.
  const explained = cell.status === 'na' && Boolean(cell.notes?.length);
  const status = explained ? '' : STATUS_LABELS[cell.status];

  return (
    <div className="flex flex-col gap-3 text-xs" data-line={row.line}>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">
          {row.label} · {method.label}
        </p>
        {cell.status !== 'na' && (
          <p className="text-xl font-semibold tabular-nums">
            {formatCell(cell, true)}
            {unscored && cell.status === 'unscored' && (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                vs a year earlier
              </span>
            )}
          </p>
        )}
        {!explained && (
          <p className="flex items-center gap-1.5 tabular-nums">
            {!unscored && (
              <span className="text-primary">
                <StatusNode status={cell.status} className="size-3.5" />
              </span>
            )}
            {status && (
              <span className={cn('font-medium', STATUS_TONE[cell.status])}>{status}</span>
            )}
            {status && trend && <span className="text-muted-foreground">·</span>}
            {trend && (
              <span className={SENTIMENT_TONE[sentiment] ?? 'text-muted-foreground'}>{trend}</span>
            )}
          </p>
        )}
        {cell.secondary && <p className="text-muted-foreground tabular-nums">{cell.secondary}</p>}
      </div>

      {JUDGED.includes(cell.status) && parts.length === 0 && (
        <>
          <CutoffMeter {...cell} />
          <p className="sr-only">{formatThresholds(cell)}</p>
        </>
      )}

      {parts.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {parts.map((part) => (
            <PartRow key={part.label} part={part} />
          ))}
        </ul>
      )}

      {((topCause && cell.topCause) || (cell.notes?.length ?? 0) > 0) && (
        <div className="flex flex-col gap-1 text-muted-foreground">
          {topCause && cell.topCause && (
            <p>
              Top cause: <span className="font-medium text-foreground">{topCause}</span>,{' '}
              <span className="tabular-nums">{formatValue(cell.topCause.share, 'pct')}</span> of
              alert time
            </p>
          )}
          {cell.notes?.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}

      <div className="-mx-4 flex items-center justify-between gap-3 border-t px-4 pt-3">
        <Link
          href={glossaryHref(method.glossary)}
          className="text-muted-foreground underline decoration-foreground/20 underline-offset-2 hover:text-foreground hover:decoration-foreground"
        >
          How it’s measured
        </Link>
        {cell.href && (
          <Link
            href={cell.href}
            aria-label={`Open ${method.label.toLowerCase()} for ${row.label}`}
            className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
          >
            {method.label}
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
};
