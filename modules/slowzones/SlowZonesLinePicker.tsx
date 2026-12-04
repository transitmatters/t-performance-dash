import classNames from 'classnames';
import { CheckIcon } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '../../common/components/ui/toggle-group';
import { lineColorVar, needsDarkTextOn } from '../../common/styles/general';
import { SLOW_ZONES_LINE_KEYS, SLOW_ZONES_LINE_OPTIONS } from './constants/constants';
import type { SlowZonesLineName } from './types';

interface SlowZonesLinePickerProps {
  /** Unset until the page knows which line to open on. */
  value: SlowZonesLineName | undefined;
  onChange: (line: SlowZonesLineName) => void;
  /** Slow zones on each line on the map's day, once loaded. */
  counts?: Record<SlowZonesLineName, number>;
}

/**
 * Picks the line the system map shows: chips in the card header, each marked in its line's color
 * and counting its slow zones, so it's plain which lines have any before picking one.
 */
export const SlowZonesLinePicker = ({ value, onChange, counts }: SlowZonesLinePickerProps) => (
  <ToggleGroup
    type="single"
    variant="outline"
    value={value ?? ''}
    // Radix clears the value when the active chip is pressed again; keep the current line.
    onValueChange={(next) => {
      const option = SLOW_ZONES_LINE_OPTIONS.find(([key]) => key === next);
      if (option) onChange(option[0]);
    }}
    aria-label="Line to show on the map"
    // The shadcn gap utility doesn't resolve in this Tailwind build (see ButtonGroup). Rows that
    // wrap stay right-aligned with the header's other actions on desktop.
    className="flex-wrap justify-start gap-1.5 md:justify-end"
  >
    {SLOW_ZONES_LINE_OPTIONS.map(([key, label]) => {
      const lineKey = SLOW_ZONES_LINE_KEYS[key];
      const count = counts?.[key];
      return (
        <ToggleGroupItem
          key={key}
          value={key}
          aria-label={
            count === undefined
              ? label
              : `${label}, ${count} slow ${count === 1 ? 'zone' : 'zones'}`
          }
          // Arrow keys only move focus in a Radix toggle group. These are radios, so the focused line
          // is the picked one, as in a native radio group. Keyboard focus only: a click picks already.
          onFocus={(event) => {
            if (value && event.currentTarget.matches(':focus-visible')) onChange(key);
          }}
          style={lineColorVar(lineKey)}
          className={classNames(
            'gap-2 px-3 data-[state=on]:border-transparent data-[state=on]:bg-(--line-color) data-[state=on]:hover:bg-(--line-color)',
            needsDarkTextOn(lineKey)
              ? 'data-[state=on]:text-stone-900 data-[state=on]:hover:text-stone-900'
              : 'data-[state=on]:text-white data-[state=on]:hover:text-white'
          )}
        >
          {/* The line's dot; on the picked chip, whose fill already names the line, a check */}
          <span aria-hidden="true" className="grid size-3 place-items-center">
            <span className="size-2.5 rounded-full bg-(--line-color) group-data-[state=on]/toggle:hidden dark:ring-1 dark:ring-stone-400" />
            <CheckIcon
              strokeWidth={3}
              className="hidden size-3 group-data-[state=on]/toggle:block"
            />
          </span>
          {label}
          {count !== undefined && (
            <span
              aria-hidden="true"
              className="font-normal text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-current"
            >
              {count}
            </span>
          )}
        </ToggleGroupItem>
      );
    })}
  </ToggleGroup>
);
