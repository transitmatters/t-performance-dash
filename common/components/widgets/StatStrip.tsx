import type { ReactNode } from 'react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faMinus } from '@fortawesome/free-solid-svg-icons';
import { ChevronDown } from 'lucide-react';
import { InfoTooltip } from '../general/InfoTooltip';
import { Button } from '../ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import type { MiniWidgetObject, WidgetComparison } from '../../types/basicWidgets';
import { formatComparisonDelta, isImprovement, isNegligible } from './internal/comparison';

/** On-time share is the one stat that carries a verdict, so it gets sentiment color. */
const isOnTimeStat = (label: string) => label.toLowerCase().includes('on time');

interface StatCellProps {
  label: ReactNode;
  description?: string;
  children: ReactNode;
  valueClassName?: string;
  className?: string;
}

export const StatCell = ({
  label,
  description,
  children,
  valueClassName,
  className,
}: StatCellProps) => (
  // `bg-muted` rather than a fixed light grey: the figures inside inherit the card foreground, so a
  // cell pinned to stone-50 put near-white text on a near-white ground once the theme flipped.
  // `justify-between`: when one label wraps to two lines, the figures across the row still share a
  // baseline at the foot of their cells.
  <div
    className={classNames(
      'flex flex-col justify-between gap-y-1.5 bg-muted px-3.5 py-2.5',
      className
    )}
  >
    <span className="flex items-center gap-1 overline-label">
      {label}
      {description && (
        <InfoTooltip
          info={description}
          title={typeof label === 'string' ? label : undefined}
          className="leading-none normal-case"
        />
      )}
    </span>
    <span
      className={classNames(
        'text-card-foreground flex flex-row items-baseline gap-x-1 text-xl leading-none font-semibold tabular-nums',
        valueClassName
      )}
    >
      {children}
    </span>
  </div>
);

const ComparisonArrow = ({ comparison }: { comparison: WidgetComparison }) => {
  const negligible = isNegligible(comparison);
  return (
    <span
      title={
        negligible
          ? `About the same as ${comparison.label}`
          : `${formatComparisonDelta(comparison)} ${
              comparison.delta > 0 ? 'higher' : 'lower'
            } than ${comparison.label}`
      }
      className={classNames(
        'cursor-default text-xs',
        negligible
          ? 'text-muted-foreground'
          : isImprovement(comparison)
            ? 'text-green-700 dark:text-green-400'
            : 'text-red-600 dark:text-red-400'
      )}
    >
      <FontAwesomeIcon
        icon={negligible ? faMinus : comparison.delta > 0 ? faArrowUp : faArrowDown}
        size="xs"
      />
    </span>
  );
};

interface StatStripProps {
  widgetObjects: MiniWidgetObject[];
  /** A line under the strip saying what the figures are taken over. */
  caption?: ReactNode;
}

/**
 * The summary numbers under a chart, as a hairline-separated strip. The 10th and 90th percentiles
 * read as one range rather than two unrelated figures, so they share a cell when both are present.
 *
 * On a phone only the median and the on-time share sit under the chart; the rest opens below them
 * on request, so the chart stays the first thing read.
 *
 * A figure here never breaks inside itself ("13m" over "22s"), so these cells are
 * `whitespace-nowrap`. That lives here rather than in `StatCell`, whose plain-text values (Regional
 * Rail's "3 hr 10 min") have to be able to wrap in a narrow cell.
 */
export const StatStrip = ({ widgetObjects, caption }: StatStripProps) => (
  <>
    <StatStripCells widgetObjects={widgetObjects} />
    {caption && <p className="mt-1.5 text-xs text-muted-foreground">{caption}</p>}
  </>
);

const StatStripCells = ({ widgetObjects }: Pick<StatStripProps, 'widgetObjects'>) => {
  const isMobile = !useBreakpoint('md');
  const entries: StripEntry[] = [];

  for (let index = 0; index < widgetObjects.length; index++) {
    const widget = widgetObjects[index];
    const next = widgetObjects[index + 1];

    if (widget.text === '10th percentile' && next?.text === '90th percentile') {
      entries.push({
        // On a phone the range takes a whole row so it reads on one line, as on desktop.
        wide: true,
        lead: false,
        render: (className) => (
          // Long trips don't fit "13m 22s – 17m 41s" on one line in a narrow cell, so the range
          // wraps at the dash. The dash stays with the first figure so no line starts with it.
          <StatCell
            key={widget.text}
            className={className}
            label="10th–90th percentile"
            valueClassName="flex-wrap whitespace-nowrap"
          >
            <span className="flex items-baseline gap-x-1">
              {widget.widgetValue.getFormattedValue()}
              <span className="text-muted-foreground">–</span>
            </span>
            {next.widgetValue.getFormattedValue()}
          </StatCell>
        ),
      });
      index++;
      continue;
    }

    const onTime = isOnTimeStat(widget.text);
    const percentage = onTime ? widget.widgetValue.value : undefined;
    entries.push({
      wide: false,
      lead: onTime || widget.text === 'Median',
      render: (className) => (
        <StatCell
          key={widget.text}
          className={className}
          label={widget.text}
          description={widget.description}
          valueClassName={classNames(
            'whitespace-nowrap',
            onTime &&
              percentage !== undefined &&
              (percentage >= 0.7
                ? 'text-green-700 dark:text-green-400'
                : 'text-red-700 dark:text-red-400')
          )}
        >
          {widget.widgetValue.getFormattedValue()}
          {widget.comparison && <ComparisonArrow comparison={widget.comparison} />}
        </StatCell>
      ),
    });
  }

  const lead = entries.filter((entry) => entry.lead);
  if (!isMobile || lead.length === 0) return <StripGrid entries={entries} />;
  const rest = entries.filter((entry) => !entry.lead);
  return (
    <Collapsible className="group/stats">
      <StripGrid entries={lead} />
      {rest.length > 0 && (
        <>
          <CollapsibleContent>
            <StripGrid entries={rest} />
          </CollapsibleContent>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="mt-1 -ml-2 text-muted-foreground">
              <span className="group-data-[state=open]/stats:hidden">More stats</span>
              <span className="hidden group-data-[state=open]/stats:inline">Fewer stats</span>
              <ChevronDown
                className="transition-transform group-data-[state=open]/stats:rotate-180 motion-reduce:transition-none"
                aria-hidden
              />
            </Button>
          </CollapsibleTrigger>
        </>
      )}
    </Collapsible>
  );
};

const StripGrid = ({ entries }: { entries: StripEntry[] }) => {
  const fullRow = phoneSpans(entries);
  return (
    <StatStripGrid>
      {entries.map((entry, i) => entry.render(fullRow[i] ? 'max-md:col-span-2' : undefined))}
    </StatStripGrid>
  );
};

interface StripEntry {
  wide: boolean;
  lead: boolean;
  render: (className?: string) => ReactNode;
}

/**
 * Below the md breakpoint, where the app switches to its mobile layout, the strip is two columns.
 * A wide cell takes a row of its own, and so does a cell that would otherwise sit alone at the end
 * of a row, so no row ends in an empty grey cell.
 */
const phoneSpans = (entries: StripEntry[]): boolean[] => {
  let column = 0;
  return entries.map((entry, i) => {
    const following = entries[i + 1];
    const full = entry.wide || (column === 0 && (following === undefined || following.wide));
    column = full || column === 1 ? 0 : 1;
    return full;
  });
};

/** The strip's hairline grid, for cells built directly with `StatCell`. */
export const StatStripGrid = ({ children }: { children: ReactNode }) => (
  <div
    // The container color shows through the 1px gaps as the hairlines between cells, so it has to
    // be a border token rather than a fixed black tint that vanishes on a dark card.
    className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-sm bg-border md:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]"
  >
    {children}
  </div>
);
