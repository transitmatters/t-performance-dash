import { ArrowRight } from 'lucide-react';
import { Link } from '../../../common/components/general/Link';
import { glossaryHref } from '../../../common/constants/glossary';
import { METRICS, UNSCORED_METRICS, definitionFor } from '../config';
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
import { cn } from '../../../common/utils/cn';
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

/** One measure behind a combined cell: its own figure, status, cut-offs and page. */
const PartDetail = ({ part }: { part: CellPart }) => {
  const judged = JUDGED.includes(part.status);
  return (
    <li className="flex flex-col">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-primary">
          <StatusNode status={part.status} className="size-3.5" />
        </span>
        <span className="font-medium">
          {part.href ? (
            <Link href={part.href} className="hover:underline">
              {part.label}
            </Link>
          ) : (
            part.label
          )}
        </span>
        <span className="ml-auto tabular-nums">
          {formatValue(part.score, part.scoreUnit)}
          {part.unitLabel && part.score !== null && ` ${part.unitLabel}`}
        </span>
        {STATUS_LABELS[part.status] && (
          <span className={cn('font-medium', STATUS_TONE[part.status])}>
            {STATUS_LABELS[part.status]}
          </span>
        )}
      </div>
      {judged && (
        <>
          <CutoffMeter {...part} />
          <p className="sr-only">{formatThresholds(part)}</p>
        </>
      )}
    </li>
  );
};

/** Everything behind one stop: the number, where it sits against its cut-offs, and what it means. */
export const CellDetail = ({ row, cell }: CellDetailProps) => {
  const method = METRICS[cell.metric];
  const trend = formatTrend(cell);
  const definition = definitionFor(cell.metric, row.id);
  const sentiment = cell.direction
    ? trendSentiment(cell.trend, cell.direction, cell.trendBasis)
    : 'flat';
  const unscored = UNSCORED_METRICS.includes(cell.metric);
  const topCause = topCauseLabel(cell, row.line);
  const hasParts = Boolean(cell.parts?.length);
  const judged = JUDGED.includes(cell.status) && !hasParts;
  // A year-ago baseline and a year-ago trend are one comparison, so they share a line.
  const trendOnBaseline = cell.trendBasis === 'yearAgo' && Boolean(cell.baselineLabel);
  const trendText = trend && trendOnBaseline ? trend.replace(/ vs a year ago$/, '') : trend;

  return (
    <div className="flex flex-col gap-3" data-line={row.line}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium">
          {row.label} · {method.label}
        </span>
        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 text-xs font-medium',
            STATUS_TONE[cell.status]
          )}
        >
          {STATUS_LABELS[cell.status]}
          {!unscored && (
            <span className="text-primary">
              <StatusNode status={cell.status} className="size-4" />
            </span>
          )}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {cell.status !== 'na' && (
          <p className="text-xl font-semibold tabular-nums">
            {formatCell(cell, true)}
            {cell.status === 'unscored' && (
              <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                vs a year earlier
              </span>
            )}
          </p>
        )}
        <div className="flex flex-col gap-0.5 text-xs text-muted-foreground tabular-nums">
          {cell.secondary && <p>{cell.secondary}</p>}
          {cell.baselineLabel && (
            <p>
              {cell.baselineLabel}
              {trendOnBaseline && trendText && (
                <span className={SENTIMENT_TONE[sentiment]}> · {trendText}</span>
              )}
            </p>
          )}
          {trendText && !trendOnBaseline && (
            <p className={SENTIMENT_TONE[sentiment]}>{trendText}</p>
          )}
        </div>
      </div>

      {judged && (
        <>
          <CutoffMeter {...cell} />
          <p className="sr-only">{formatThresholds(cell)}</p>
        </>
      )}

      {hasParts && (
        <ul className="flex flex-col gap-2 rounded-md border px-2.5 pt-2 pb-1">
          {cell.parts?.map((part) => (
            <PartDetail key={part.label} part={part} />
          ))}
        </ul>
      )}

      {topCause && cell.topCause && (
        <p className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs">
          <span className="text-muted-foreground">Top cause</span>
          <span className="font-medium">{topCause}</span>
          <span className="ml-auto text-muted-foreground tabular-nums">
            {formatValue(cell.topCause.share, 'pct')} of alert time
          </span>
        </p>
      )}

      {cell.notes && cell.notes.length > 0 && (
        <div className="flex flex-col gap-1 text-xs">
          {cell.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}

      {(definition || cell.href) && (
        <div className="-mx-4 flex flex-col gap-2 border-t px-4 pt-3 text-xs">
          {definition && (
            <p className="text-muted-foreground">
              {definition}{' '}
              <Link
                href={glossaryHref(method.glossary)}
                className="whitespace-nowrap text-foreground underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground"
              >
                How it’s measured
              </Link>
            </p>
          )}
          {cell.href && (
            <Link
              href={cell.href}
              className="inline-flex items-center gap-1 self-start font-medium underline-offset-2 hover:underline"
            >
              Open {method.label.toLowerCase()} for {row.label}
              <ArrowRight className="size-3" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </div>
  );
};
