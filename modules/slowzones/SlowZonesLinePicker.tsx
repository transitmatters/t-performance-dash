import classNames from 'classnames';
import { ToggleGroup, ToggleGroupItem } from '../../common/components/ui/toggle-group';
import { lineColorVar, needsDarkTextOn } from '../../common/styles/general';
import { SLOW_ZONES_LINE_KEYS, SLOW_ZONES_LINE_OPTIONS } from './constants/constants';
import type { SlowZonesLineName } from './types';

interface SlowZonesLinePickerProps {
  value: SlowZonesLineName;
  onChange: (line: SlowZonesLineName) => void;
}

/**
 * Picks the line the system map shows: chips in the card header, each marked in its line's color,
 * so it's plain that the map shows one line and others can be picked.
 */
export const SlowZonesLinePicker = ({ value, onChange }: SlowZonesLinePickerProps) => (
  <ToggleGroup
    type="single"
    variant="outline"
    value={value}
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
      return (
        <ToggleGroupItem
          key={key}
          value={key}
          style={lineColorVar(lineKey)}
          className={classNames(
            'gap-2 px-3 data-[state=on]:border-transparent data-[state=on]:bg-(--line-color) data-[state=on]:hover:bg-(--line-color)',
            needsDarkTextOn(lineKey)
              ? 'data-[state=on]:text-stone-900 data-[state=on]:hover:text-stone-900'
              : 'data-[state=on]:text-white data-[state=on]:hover:text-white'
          )}
        >
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-(--line-color) group-data-[state=on]/toggle:bg-current"
          />
          {label}
        </ToggleGroupItem>
      );
    })}
  </ToggleGroup>
);
