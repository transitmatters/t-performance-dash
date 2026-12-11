import type { ReactNode } from 'react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowUp, faMinus } from '@fortawesome/free-solid-svg-icons';
import { InfoTooltip } from '../general/InfoTooltip';
import type { MiniWidgetObject, WidgetComparison } from '../../types/basicWidgets';
import { formatComparisonDelta, isImprovement, isNegligible } from './internal/comparison';

/** On-time share is the one stat that carries a verdict, so it gets sentiment color. */
const isOnTimeStat = (label: string) => label.toLowerCase().includes('on time');

interface StatCellProps {
  label: ReactNode;
  description?: string;
  children: ReactNode;
  valueClassName?: string;
}

export const StatCell = ({ label, description, children, valueClassName }: StatCellProps) => (
  // `bg-muted` rather than a fixed light grey: the figures inside inherit the card foreground, so a
  // cell pinned to stone-50 put near-white text on a near-white ground once the theme flipped.
  <div className="flex flex-col gap-y-1 bg-muted px-3.5 py-2.5">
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
}

/**
 * The summary numbers under a chart, as a hairline-separated strip. The 10th and 90th percentiles
 * read as one range rather than two unrelated figures, so they share a cell when both are present.
 *
 * A figure here never breaks inside itself ("13m" over "22s"), so these cells are
 * `whitespace-nowrap`. That lives here rather than in `StatCell`, whose plain-text values (Regional
 * Rail's "3 hr 10 min") have to be able to wrap in a narrow cell.
 */
export const StatStrip = ({ widgetObjects }: StatStripProps) => {
  const cells: ReactNode[] = [];

  for (let index = 0; index < widgetObjects.length; index++) {
    const widget = widgetObjects[index];
    const next = widgetObjects[index + 1];

    if (widget.text === '10th percentile' && next?.text === '90th percentile') {
      cells.push(
        // Long trips don't fit "13m 22s – 17m 41s" on one line in a narrow cell, so the range
        // wraps at the dash. The dash stays with the first figure so no line starts with it.
        <StatCell
          key={widget.text}
          label="10th–90th percentile"
          valueClassName="flex-wrap whitespace-nowrap"
        >
          <span className="flex items-baseline gap-x-1">
            {widget.widgetValue.getFormattedValue()}
            <span className="text-muted-foreground">–</span>
          </span>
          {next.widgetValue.getFormattedValue()}
        </StatCell>
      );
      index++;
      continue;
    }

    const onTime = isOnTimeStat(widget.text);
    const percentage = onTime ? widget.widgetValue.value : undefined;
    cells.push(
      <StatCell
        key={widget.text}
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
    );
  }

  return <StatStripGrid>{cells}</StatStripGrid>;
};

/** The strip's hairline grid, for cells built directly with `StatCell`. */
export const StatStripGrid = ({ children }: { children: ReactNode }) => (
  <div
    // The container color shows through the 1px gaps as the hairlines between cells, so it has to
    // be a border token rather than a fixed black tint that vanishes on a dark card.
    className="mt-3 grid gap-px overflow-hidden rounded-sm bg-border"
    style={{ gridTemplateColumns: `repeat(auto-fit, minmax(9rem, 1fr))` }}
  >
    {children}
  </div>
);
