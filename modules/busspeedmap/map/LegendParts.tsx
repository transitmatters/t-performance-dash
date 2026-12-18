import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { Popover, PopoverContent, PopoverTrigger } from '../../../common/components/ui/popover';
import { FOCUS_RING_ON_SURFACE } from '../../../common/styles/general';
import { cn } from '../../../common/utils/cn';
import { NO_SPEED_COLOR } from '../constants';

// Shared by the bus and subway speed maps' legends.

export const LegendRow = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600 dark:text-stone-400">
    {children}
  </div>
);

interface LegendRampProps {
  label: string;
  stops: [number, string][];
  formatValue?: (value: number) => string;
  swatchClassName?: string;
}

export const LegendRamp = ({
  label,
  stops,
  formatValue = String,
  swatchClassName = 'w-9',
}: LegendRampProps) => (
  <div className="flex items-center gap-2">
    <span>{label}</span>
    <div className="flex overflow-hidden rounded-sm">
      {stops.map(([value, color]) => (
        <div key={value} className={cn('flex flex-col items-center', swatchClassName)}>
          <div className="h-2.5 w-full" style={{ backgroundColor: color }} />
          <span className="text-xs leading-tight tabular-nums">{formatValue(value)}</span>
        </div>
      ))}
    </div>
  </div>
);

/** The grey of a segment with no speed, and why it has none. */
export const LegendNoSpeed = ({ children }: { children: ReactNode }) => (
  <span className="flex items-center gap-1.5">
    <span
      aria-hidden
      className="h-1 w-6 rounded-full"
      style={{ backgroundColor: NO_SPEED_COLOR }}
    />
    {children}
  </span>
);

export const LegendInfo = ({ label, children }: { label: string; children: ReactNode }) => (
  <Popover>
    <PopoverTrigger
      className={`flex size-5 items-center justify-center rounded-full text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 ${FOCUS_RING_ON_SURFACE}`}
      aria-label={label}
    >
      <FontAwesomeIcon icon={faCircleInfo} className="size-3.5" aria-hidden />
    </PopoverTrigger>
    <PopoverContent
      align="end"
      collisionPadding={12}
      className="w-80 text-sm text-muted-foreground"
    >
      {children}
    </PopoverContent>
  </Popover>
);
