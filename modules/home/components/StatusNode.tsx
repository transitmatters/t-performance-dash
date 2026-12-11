import { Star } from 'lucide-react';
import { cn } from '../../../common/utils/cn';
import type { Status } from '../types';

interface StatusNodeProps {
  status: Status;
  className?: string;
}

/**
 * A strip-map stop whose shape carries the status, so it reads without color: a starred stop for
 * a win, a solid stop for good, an open ring for `room`, a dashed ring with "!" for `problem`, a
 * hatched stop when there isn't enough data, and a dash when it isn't measured or scored. Drawn in
 * the current text color (the line's color via `text-primary`). Decorative.
 */
export const StatusNode = ({ status, className }: StatusNodeProps) => {
  if (status === 'na' || status === 'unscored') {
    return (
      <span
        aria-hidden="true"
        className={cn('inline-block h-0.5 w-3 rounded-full bg-muted-foreground/40', className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-status={status}
      className={cn(
        'relative inline-flex size-5 shrink-0 items-center justify-center rounded-full',
        status === 'win' && 'bg-current shadow-[0_0_0_4px] shadow-current/20',
        status === 'good' && 'bg-current',
        status === 'room' && 'border-[3px] border-current bg-background',
        status === 'problem' && 'border-2 border-dashed border-current bg-background',
        status === 'insufficient' && 'border-2 border-current/40 bg-background',
        className
      )}
      style={
        status === 'insufficient'
          ? {
              backgroundImage:
                'repeating-linear-gradient(45deg, color-mix(in oklch, currentColor 45%, transparent) 0 1.5px, transparent 1.5px 4px)',
            }
          : undefined
      }
    >
      {status === 'win' && <Star className="size-3 fill-current text-background" />}
      {status === 'problem' && (
        <svg viewBox="0 0 4 12" className="h-3/5 w-auto fill-current">
          <rect x="0.8" width="2.4" height="7.6" rx="0.4" />
          <circle cx="2" cy="10.6" r="1.4" />
        </svg>
      )}
    </span>
  );
};
