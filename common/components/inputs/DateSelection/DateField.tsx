import { useState } from 'react';
import dayjs from 'dayjs';
import classNames from 'classnames';
import { DATE_FORMAT, PRETTY_DATE_FORMAT } from '../../../constants/dates';
import { Calendar } from '../../ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { lineColorVar, needsDarkTextOn } from '../../../styles/general';
import type { Line } from '../../../types/lines';
import { useLineColorKey } from '../../../utils/router';

interface DateFieldProps {
  /** YYYY-MM-DD, matching the query-string format everywhere else in the date state. */
  value: string | undefined;
  onChange: (date: string) => void;
  /** Which date this is, for its accessible name: "Start date, Dec 10, 2026". */
  label: string;
  minDate?: string;
  maxDate?: string;
  line?: Line;
  placeholder?: string;
  className?: string;
}

/** A single date field: a button showing the current date, opening a calendar to change it. */
export const DateField = ({
  value,
  onChange,
  label,
  minDate,
  maxDate,
  line,
  placeholder = 'mm/dd/yyyy',
  className,
}: DateFieldProps) => {
  const [open, setOpen] = useState(false);
  const selected = value ? dayjs(value).toDate() : undefined;
  const min = minDate ? dayjs(minDate).toDate() : undefined;
  const max = maxDate ? dayjs(maxDate).toDate() : undefined;
  // { before, after } together is DateInterval (disables the days *between* them), not what we
  // want here — an array ORs the two matchers, disabling before min or after max independently.
  const disabledMatchers = [...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])];
  const colorKey = useLineColorKey(line);
  const needsDarkText = needsDarkTextOn(colorKey);
  const shown = selected ? dayjs(selected).format(PRETTY_DATE_FORMAT) : placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}, ${shown}`}
          className={classNames('cursor-pointer text-center tabular-nums', className)}
        >
          {shown}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        className="w-auto p-0"
        style={{
          ...lineColorVar(colorKey),
          // The calendar's selected-day styling is themed via --primary; point it at the line
          // color rather than adding a separate override for every possible line.
          '--primary': 'var(--line-color)',
          '--primary-foreground': needsDarkText ? 'var(--color-stone-900)' : '#fff',
        }}
      >
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? max ?? min}
          startMonth={min}
          endMonth={max}
          disabled={disabledMatchers}
          onSelect={(date) => {
            if (!date) return;
            onChange(dayjs(date).format(DATE_FORMAT));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};
