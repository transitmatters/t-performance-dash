import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { InfoTooltip } from '../../../common/components/general/InfoTooltip';
import { Link } from '../../../common/components/general/Link';
import { Card, CardContent } from '../../../common/components/ui/card';
import { Button } from '../../../common/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../../../common/components/ui/popover';
import { RouteBullet } from '../../../common/components/transit/RouteBullet';
import { RouteLine } from '../../../common/components/transit/RouteLine';
import { cn } from '../../../common/utils/cn';
import { METRICS, UNSCORED_METRICS, ROWS, SCORED_METRICS } from '../config';
import type { RowConfig } from '../config';
import { STATUS_LABELS } from '../copy';
import { formatCell, roundedPercent } from '../format';
import type { Cell, MetricId, Row } from '../types';
import type { HomeState } from '../useHomeData';
import { CellDetail } from './CellDetail';
import { Placeholder } from './Placeholder';
import { StatusNode } from './StatusNode';

/** A line in the scoreboard: its config is always there, its built row once the data is in. */
interface ScoreboardLine {
  config: RowConfig;
  row?: Row;
}

const RowTitle = ({ line: { config } }: { line: ScoreboardLine }) => (
  <Link
    href={config.href}
    className="flex min-w-0 items-center gap-2 font-semibold hover:underline"
  >
    <span className="text-primary">
      <RouteBullet />
    </span>
    {config.label}
  </Link>
);

const cellLabel = (row: Row, cell: Cell) => {
  const name = `${row.label} ${METRICS[cell.metric].label}`;
  if (UNSCORED_METRICS.includes(cell.metric) && cell.status === 'unscored') {
    return `${name}: ${formatCell(cell, true)} from a year earlier. Show details.`;
  }
  const status = STATUS_LABELS[cell.status];
  if (cell.status === 'na') return `${name}: ${status}. Show details.`;
  const figure = formatCell(cell, true);
  return `${name}: ${status ? `${status}, ${figure}` : figure}. Show details.`;
};

/**
 * One stop on the strip: the node opens the detail, with the figure and its status beneath. An
 * unscored measure (ridership) isn't a stop on the line: it has no node, just its figure.
 */
const Stop = ({ row, cell, layout }: { row: Row; cell: Cell; layout: 'column' | 'row' }) => {
  const unscored = UNSCORED_METRICS.includes(cell.metric);
  return (
    <Popover>
      <PopoverTrigger
        aria-label={cellLabel(row, cell)}
        className={cn(
          'group tm-fade-in flex rounded-md transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]',
          layout === 'column'
            ? 'w-full flex-col items-center gap-1.5 px-1 py-0.5 text-center'
            : 'w-full items-center gap-3 py-2 text-left'
        )}
      >
        {unscored ? (
          <ChangeIcon cell={cell} />
        ) : (
          <span
            className={cn(
              'relative z-10 flex text-primary transition-transform motion-safe:group-hover:scale-110',
              layout === 'row' && 'w-5 justify-center'
            )}
          >
            <StatusNode status={cell.status} />
          </span>
        )}
        {layout === 'row' && (
          <span className="flex-1 text-sm font-medium">{METRICS[cell.metric].label}</span>
        )}
        {/* The node's shape carries the status (see the legend). */}
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            unscored && 'decoration-dotted underline-offset-4 group-hover:underline',
            (cell.status === 'na' || cell.status === 'insufficient') &&
              'font-normal text-muted-foreground'
          )}
        >
          {formatCell(cell)}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="center">
        <CellDetail row={row} cell={cell} />
      </PopoverContent>
    </Popover>
  );
};

/**
 * Sits where a scored stop's node does, so the figure lines up beneath it: which way the change
 * went, in a neutral color, since it isn't good or bad for the score.
 */
const ChangeIcon = ({ cell }: { cell: Cell }) => {
  // No figure (stale or too little history): nothing to point either way, so just hold the place.
  if (cell.status !== 'unscored' || cell.value === null) {
    return <span aria-hidden="true" className="size-5 shrink-0" />;
  }
  const change = roundedPercent(cell.value);
  const Icon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus;
  return (
    <Icon
      aria-hidden="true"
      className="size-5 shrink-0 text-muted-foreground transition-transform motion-safe:group-hover:scale-110"
    />
  );
};

/**
 * Holds a stop's place until its data lands: an unlit stop on the line, with bars where the figure
 * and status go, laid out like `Stop` so nothing moves when it fills in.
 */
const PendingStop = ({
  metric,
  layout,
  state,
}: {
  metric: MetricId;
  layout: 'column' | 'row';
  state: HomeState;
}) => {
  const pulse = state === 'loading';
  return (
    <span
      className={cn(
        'flex',
        layout === 'column'
          ? 'w-full flex-col items-center gap-1.5 px-1 py-0.5'
          : 'w-full items-center gap-3 py-2'
      )}
    >
      <span
        className={cn('relative z-10 flex text-primary', layout === 'row' && 'w-5 justify-center')}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block size-5 rounded-full border-2 border-current bg-card opacity-40',
            UNSCORED_METRICS.includes(metric) && 'invisible',
            pulse && 'animate-pulse motion-reduce:animate-none'
          )}
        />
      </span>
      {layout === 'row' && (
        <span className="flex-1 text-sm font-medium">{METRICS[metric].label}</span>
      )}
      <span className="text-sm font-semibold text-muted-foreground">
        {state === 'error' ? '—' : <Placeholder className="h-3.5 w-12" pulse={pulse} />}
      </span>
    </span>
  );
};

/** Stands in for a cell the published file doesn't have yet. */
const missingCell = (metric: MetricId): Cell => ({
  metric,
  status: 'na',
  score: null,
  value: null,
  unit: 'pct',
  trend: null,
});

const LineStop = ({
  line: { row },
  metric,
  layout,
  state,
}: {
  line: ScoreboardLine;
  metric: MetricId;
  layout: 'column' | 'row';
  state: HomeState;
}) =>
  row ? (
    <Stop row={row} cell={row.cells[metric] ?? missingCell(metric)} layout={layout} />
  ) : (
    <PendingStop metric={metric} layout={layout} state={state} />
  );

/** Ridership sits apart from the scored measures, in its own tinted column. */
const UNSCORED_CELL = 'border-l border-dashed bg-muted/40 px-1 lg:pr-4';

const MetricHeader = ({ metric }: { metric: MetricId }) => (
  <span className="inline-flex items-center gap-1">
    {METRICS[metric].label}
    <InfoTooltip info={METRICS[metric].summary} className="leading-none" />
  </span>
);

const DesktopTable = ({ lines, state }: { lines: ScoreboardLine[]; state: HomeState }) => {
  const renderRow = (line: ScoreboardLine, index: number) => (
    <tr
      key={line.config.id}
      data-line={line.config.line}
      className="tm-reveal border-b last:border-0"
      style={{ '--reveal-index': index }}
    >
      <th scope="row" className="w-56 py-3 pr-2 pl-6 text-left align-top font-normal">
        <RowTitle line={line} />
      </th>
      {SCORED_METRICS.map((metric, i) => (
        <td key={metric} className="relative px-1 py-3 align-top">
          {/* The line runs through its stops; it starts and ends at the first and last one. */}
          <span
            className={cn(
              'pointer-events-none absolute top-[22px] text-primary opacity-40',
              i === 0 ? 'left-1/2' : 'left-0',
              i === SCORED_METRICS.length - 1 ? 'right-1/2' : 'right-0'
            )}
          >
            <RouteLine />
          </span>
          <LineStop line={line} metric={metric} layout="column" state={state} />
        </td>
      ))}
      <td aria-hidden="true" />
      {UNSCORED_METRICS.map((metric) => (
        <td key={metric} className={cn(UNSCORED_CELL, 'py-3 align-top')}>
          <LineStop line={line} metric={metric} layout="column" state={state} />
        </td>
      ))}
    </tr>
  );

  return (
    <table className="hidden w-full table-fixed text-sm lg:table">
      <thead>
        <tr className="border-b">
          <th scope="col" className="w-56 pt-4 pb-2 pl-6 text-left">
            <span className="sr-only">Line</span>
          </th>
          {SCORED_METRICS.map((metric) => (
            <th
              scope="col"
              key={metric}
              className="pt-4 pb-2 align-bottom text-xs font-medium text-muted-foreground"
            >
              <MetricHeader metric={metric} />
            </th>
          ))}
          <th aria-hidden="true" className="w-4" />
          {UNSCORED_METRICS.map((metric) => (
            <th
              scope="col"
              key={metric}
              className={cn(
                UNSCORED_CELL,
                'pt-4 pb-2 align-bottom text-xs font-medium text-muted-foreground'
              )}
            >
              <MetricHeader metric={metric} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{lines.map(renderRow)}</tbody>
    </table>
  );
};

const MobileStrips = ({ lines, state }: { lines: ScoreboardLine[]; state: HomeState }) => (
  <ul className="flex flex-col gap-3 lg:hidden">
    {lines.map((line, index) => (
      <li
        key={line.config.id}
        data-line={line.config.line}
        className="tm-reveal rounded-xl border bg-card px-4 py-3"
        style={{ '--reveal-index': index }}
      >
        <RowTitle line={line} />
        <div className="relative mt-2">
          <span className="pointer-events-none absolute top-5 bottom-5 left-2.5 -translate-x-1/2 text-primary opacity-40">
            <RouteLine orientation="vertical" />
          </span>
          <ul>
            {SCORED_METRICS.map((metric) => (
              <li key={metric}>
                <LineStop line={line} metric={metric} layout="row" state={state} />
              </li>
            ))}
          </ul>
        </div>
        <ul className="mt-1 border-t border-dashed pt-1" aria-label="Not scored">
          {UNSCORED_METRICS.map((metric) => (
            <li key={metric}>
              <LineStop line={line} metric={metric} layout="row" state={state} />
            </li>
          ))}
        </ul>
      </li>
    ))}
  </ul>
);

export const Scoreboard = ({
  rows,
  state,
  onRetry,
}: {
  rows?: Row[];
  state: HomeState;
  onRetry: () => void;
}) => {
  // Named as in the sidebar everywhere on the row, popover and screen-reader label included,
  // rather than by the published file's own label.
  const lines = ROWS.map((config) => {
    const row = rows?.find((r) => r.id === config.id);
    return { config, row: row && { ...row, label: config.label } };
  });
  return (
    <Card id="card" aria-busy={state === 'loading'} className="scroll-mt-6 lg:py-0">
      <h2 className="sr-only">Scoreboard</h2>
      <CardContent className="px-3 lg:px-0">
        {state === 'loading' && <p className="sr-only">Loading the latest numbers.</p>}
        {state === 'error' && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm lg:mx-6 lg:mt-4"
          >
            <span>
              Couldn't load the latest numbers. Each line's own pages are still up to date.
            </span>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
        <DesktopTable lines={lines} state={state} />
        <MobileStrips lines={lines} state={state} />
      </CardContent>
    </Card>
  );
};
