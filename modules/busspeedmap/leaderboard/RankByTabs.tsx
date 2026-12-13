import { useEffect, useRef } from 'react';
import { Tabs, TabsList, TabsTrigger } from '../../../common/components/ui/tabs';
import { useLinePage } from '../../../common/hooks/usePageParams';
import { lineColorVar } from '../../../common/styles/general';
import type { LeaderboardMetric } from '../types';

interface RankByTabsProps {
  value: LeaderboardMetric;
  options: [LeaderboardMetric, string][];
  onChange: (value: LeaderboardMetric) => void;
}

/**
 * Every ranking as a tab, so they can all be seen and moved between at once. Labelled, as "Speed"
 * and "Battery-electric" alone don't say what they choose. On phones the tabs scroll sideways
 * under a fade that shows there are more, and the one picked is scrolled into view, as a link can
 * open on any of them.
 */
export const RankByTabs = ({ value, options, onChange }: RankByTabsProps) => {
  const { colorKey } = useLinePage();
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = wrapperRef.current?.querySelector<HTMLElement>('[data-slot="tabs-list"]');
    const active = list?.querySelector<HTMLElement>('[data-state="active"]');
    if (!list || !active) return;
    // Set directly rather than with scrollIntoView, which would scroll the page as well.
    list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2;
  }, [value]);

  return (
    <div
      ref={wrapperRef}
      className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2"
    >
      <span id="rank-by-label" className="text-sm text-stone-600 dark:text-stone-400">
        Rank by
      </span>
      <Tabs
        value={value}
        onValueChange={(next) => {
          const option = options.find(([key]) => key === next);
          if (option) onChange(option[0]);
        }}
        className="min-w-0"
      >
        <TabsList
          aria-labelledby="rank-by-label"
          style={lineColorVar(colorKey)}
          className="max-w-full justify-start overflow-x-auto max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] max-sm:pr-8"
        >
          {options.map(([key, label]) => (
            <TabsTrigger key={key} value={key} className="flex-none px-2.5">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
};
