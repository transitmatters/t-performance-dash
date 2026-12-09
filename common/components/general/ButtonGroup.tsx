import classNames from 'classnames';
import type { ReactElement } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group';
import { lineColorVar, needsDarkTextOn } from '../../styles/general';
import type { Line } from '../../types/lines';
import { useLineColorKey } from '../../utils/router';

// Sized to the active item rather than the wrapper, so a margin or height that callers put on the
// group through additionalDivClass can't stretch the pill past the buttons.
const placePill = (pill: HTMLElement, active: HTMLElement) => {
  pill.style.transform = `translateX(${active.offsetLeft}px)`;
  pill.style.top = `${active.offsetTop}px`;
  pill.style.width = `${active.offsetWidth}px`;
  pill.style.height = `${active.offsetHeight}px`;
};

interface ButtonGroupProps<K, T> {
  options: [K, T][];
  pressFunction: (value: K) => void;
  selectedIndex?: number;
  additionalDivClass?: string;
  additionalButtonClass?: string;
  line?: Line;
}

/**
 * A segmented control: the options are alternative views of the same chart, not navigation, so this
 * is a single-select toggle group rather than tabs.
 */
export const ButtonGroup: <T extends string, K extends string>(
  props: ButtonGroupProps<K, T>
) => ReactElement<ButtonGroupProps<K, T>> = ({
  options,
  pressFunction,
  selectedIndex = 0,
  additionalDivClass,
  additionalButtonClass,
  line,
}) => {
  // Radix's ToggleGroup is fully controlled by `value`, unlike the Headless UI Tab.Group this
  // replaced (which tracked its own selection when a caller didn't pass selectedIndex). Mirror
  // that tolerance here: track selection internally, syncing from the prop when it's actually
  // driven externally, so callers that never pass selectedIndex still update on click instead of
  // staying pinned to the first option.
  const [internalIndex, setInternalIndex] = useState(selectedIndex);
  const [prevSelectedIndex, setPrevSelectedIndex] = useState(selectedIndex);
  if (selectedIndex !== prevSelectedIndex) {
    setPrevSelectedIndex(selectedIndex);
    setInternalIndex(selectedIndex);
  }

  const selected = options[internalIndex]?.[0];
  const select = (value: string) => {
    const index = options.findIndex(([key]) => key === value);
    const option = options[index];
    if (!option || index === internalIndex) return;
    setInternalIndex(index);
    pressFunction(option[0]);
  };
  const colorKey = useLineColorKey(line);
  const needsDarkText = needsDarkTextOn(colorKey);

  // The active pill slides between items instead of each item's background snapping on/off —
  // measured via DOM query since the underlying Radix items aren't ref-forwarding components.
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const isFirstMove = useRef(true);

  const movePill = useCallback(
    (animate: boolean) => {
      const container = containerRef.current;
      const pill = pillRef.current;
      if (!container || !pill) return;
      const items = container.querySelectorAll<HTMLElement>('[data-slot="toggle-group-item"]');
      const active = items[internalIndex];
      if (!active) return;
      if (!animate) {
        const prevTransition = pill.style.transition;
        pill.style.transition = 'none';
        placePill(pill, active);
        pill.getBoundingClientRect(); // force layout so the snap applies before transitions return
        pill.style.transition = prevTransition;
      } else {
        placePill(pill, active);
      }
    },
    [internalIndex]
  );

  useLayoutEffect(() => {
    movePill(!isFirstMove.current);
    isFirstMove.current = false;
  }, [movePill]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const resizeObserver = new ResizeObserver(() => movePill(false));
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [movePill]);

  return (
    <div ref={containerRef} className="relative isolate" style={lineColorVar(colorKey)}>
      <span
        ref={pillRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-0 h-0 w-0 rounded-lg bg-(--line-color) transition-[transform,width] duration-(--tabs-dur) ease-(--tabs-ease) motion-reduce:transition-none"
      />
      <ToggleGroup
        type="single"
        value={selected}
        // Radix clears the value when the active item is pressed again; keep the current selection.
        onValueChange={(value) => value && select(value)}
        variant="outline"
        // shadcn's gap utility here (`gap-[--spacing(var(--gap))]`) isn't resolving in this Tailwind
        // build — computed gap comes out `normal` (0px), so the items touch. Set it explicitly.
        className={classNames('w-full gap-1.5', additionalDivClass)}
      >
        {options.map(([value, label]) => (
          <ToggleGroupItem
            key={value}
            value={value}
            aria-label={label}
            // Arrow keys only move focus in a Radix toggle group. Its items are radios, so select the
            // focused one, as a native radio group does. Keyboard focus only: a click selects already.
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) select(value);
            }}
            className={classNames(
              // shadcn's item is shrink-0; these need to divide the row, not each claim all of it.
              // relative z-10 keeps the label above the sliding pill. toggleVariants' own
              // data-[state=on]:bg-muted would otherwise paint opaque over the pill underneath, and
              // the outline variant's border would otherwise draw a second, mismatched ring around it.
              'relative z-10 min-w-0 flex-1 shrink basis-0 bg-transparent text-sm data-[state=on]:border-transparent data-[state=on]:bg-transparent',
              needsDarkText ? 'data-[state=on]:text-stone-900' : 'data-[state=on]:text-white',
              additionalButtonClass
            )}
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
};
