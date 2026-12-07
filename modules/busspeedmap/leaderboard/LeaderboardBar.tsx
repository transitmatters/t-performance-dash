import { useLinePage } from '../../../common/hooks/usePageParams';
import { lineColorVar } from '../../../common/styles/general';
import type { LeaderboardMetricConfig } from '../types';
import type { LeaderboardScale } from '../utils';
import { ranksAheadOfSystem } from '../utils';

interface LeaderboardBarProps {
  value: number;
  scale: LeaderboardScale;
  metric: LeaderboardMetricConfig;
}

/**
 * A route's figure as a bar, with a tick at the system figure. Routes ranking ahead of the system
 * take the line's color, so where the list crosses the system figure shows without reading it.
 */
export const LeaderboardBar = ({ value, scale, metric }: LeaderboardBarProps) => {
  const { colorKey } = useLinePage();
  const ahead = ranksAheadOfSystem(value, scale.system, metric);
  return (
    // Decorative: the figure beside it says the same in words.
    <span
      aria-hidden
      style={lineColorVar(colorKey)}
      className="relative hidden h-1.5 w-24 rounded-full bg-stone-100 sm:block lg:w-40 dark:bg-stone-800"
    >
      <span
        className={`absolute inset-y-0 left-0 rounded-full ${ahead ? 'bg-(--line-color)' : 'bg-stone-300 dark:bg-stone-600'}`}
        style={{ width: `${(100 * value) / scale.max}%` }}
      />
      {scale.system !== undefined && (
        <span
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${(100 * scale.system) / scale.max}%` }}
        />
      )}
    </span>
  );
};
