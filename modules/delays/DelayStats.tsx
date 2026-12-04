import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import type { Line } from '../../common/types/lines';
import { formatShare } from '../../common/utils/percent';
import { halvesDetail, statDelta } from '../../common/utils/statDelta';
import { type DelayAgg, AGG_PERIOD, delayMeasure, formatDelay } from './format';
import type { StatsRow } from './utils';
import { getDelayStats } from './utils';

interface DelayStatsProps {
  /** Rows covering exactly the selected dates. */
  data: StatsRow[];
  agg: DelayAgg;
  line?: Line;
  /** Whether the rows count how long alerts were up, rather than the delay they stated. */
  isActual: boolean;
}

const deltaFor = (before: number, after: number) => {
  const delta = after - before;
  return statDelta({
    delta,
    negligible: 1,
    magnitude: `${delta > 0 ? '+' : delta < 0 ? '-' : ''}${formatDelay(delta)}`,
    words: ['better', 'worse'],
    higherIsBetter: false,
    detail: halvesDetail(before, after, formatDelay),
  });
};

export const DelayStats = ({ data, agg, line, isActual }: DelayStatsProps) => {
  const stats = getDelayStats(data, agg, line);
  if (!Number.isFinite(stats.avgDelay)) return null;

  return (
    <StatCardGrid>
      <StatCard label={delayMeasure(isActual)} value={formatDelay(stats.totalDelay)} />
      <StatCard
        label={`Avg per ${AGG_PERIOD[agg]}`}
        value={formatDelay(stats.avgDelay)}
        delta={deltaFor(stats.avgDelayBefore, stats.avgDelayAfter)}
      />
      {stats.topReasonLabel && stats.topReasonShare != null && (
        <StatCard
          label={`Top cause: ${stats.topReasonLabel}`}
          value={formatShare(stats.topReasonShare)}
          unit="of delay time"
        />
      )}
    </StatCardGrid>
  );
};
