import type { CSSProperties } from 'react';
import { cn } from '../../../common/utils/cn';
import { thresholdLabels } from '../format';
import type { Cell } from '../types';

type CutoffMeterProps = Pick<Cell, 'score' | 'thresholds' | 'direction' | 'scoreUnit'> & {
  metric?: Cell['metric'];
};

// Room past the farthest mark, so neither end sits on the track's edge.
const HEADROOM = 1.15;

/** A label sits beside its rule, never across it: to the right, or to the left near the far end. */
const beside = (at: number): CSSProperties =>
  at > 0.7 ? { right: `calc(${(1 - at) * 100}% + 4px)` } : { left: `calc(${at * 100}% + 4px)` };

const Rule = ({ at }: { at: number }) => (
  <span
    className="absolute -top-1 -bottom-1 border-l-[1.5px] border-dashed border-foreground/40"
    style={{ left: `${at * 100}%` }}
  />
);

/**
 * Where a score sits against its Win and Good cut-offs, drawn like the home page's system charts:
 * a track, the cut-offs as dashed rules, and the score as a dot in the line's color. The stretch
 * that meets Good is tinted. Decorative; the caller says the same in words for screen readers.
 */
export const CutoffMeter = ({
  score,
  thresholds,
  direction,
  scoreUnit,
  metric,
}: CutoffMeterProps) => {
  const labels = thresholdLabels({ thresholds, direction, scoreUnit, metric });
  if (!labels || !thresholds || score === null || !Number.isFinite(score)) return null;
  const [win, good] = thresholds;
  const cap = Math.max(score, win, good) * HEADROOM;
  if (cap <= 0) return null;
  const at = (value: number) => Math.min(Math.max(value / cap, 0), 1);
  const goodAt = at(good);

  return (
    <div
      aria-hidden
      className="relative py-[18px] text-xs leading-4 text-muted-foreground tabular-nums"
    >
      <span className="absolute top-0 whitespace-nowrap" style={beside(at(win))}>
        {labels.win}
      </span>
      <div className="relative h-1.5 rounded-full bg-muted">
        <span
          className={cn(
            'absolute inset-y-0 bg-green-600/20 dark:bg-green-400/20',
            direction === 'lower' ? 'left-0 rounded-l-full' : 'right-0 rounded-r-full'
          )}
          style={{ width: `${(direction === 'lower' ? goodAt : 1 - goodAt) * 100}%` }}
        />
        <Rule at={at(win)} />
        <Rule at={goodAt} />
        <span
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-popover"
          style={{ left: `${at(score) * 100}%` }}
        />
      </div>
      <span className="absolute bottom-0 whitespace-nowrap" style={beside(goodAt)}>
        {labels.good}
      </span>
    </div>
  );
};
