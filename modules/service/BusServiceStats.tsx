import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import { halvesDetail, statDelta } from '../../common/utils/statDelta';
import type { AggType } from '../speed/constants/speeds';
import { formatDeliveredPct } from '../overview/BusServiceChart';
import type { getBusServiceStats } from './utils/busService';
import { PERIOD_NOUNS } from './utils/busService';

const WORDS: [string, string] = ['better', 'worse'];

const formatShare = (share: number) => formatDeliveredPct(100 * share);
const formatPoints = (delta: number) => `${delta > 0 ? '+' : ''}${(100 * delta).toFixed(1)} pts`;

interface BusServiceStatsProps {
  stats: ReturnType<typeof getBusServiceStats>;
  agg: AggType;
}

/** The bus Service page's summary cards. Service delivered is left off before trips are counted. */
export const BusServiceStats = ({ stats, agg }: BusServiceStatsProps) => {
  const scheduledDelta = stats.scheduledAfter - stats.scheduledBefore;
  const deliveredDelta = stats.deliveredAfter - stats.deliveredBefore;
  return (
    <StatCardGrid>
      <StatCard
        label="Scheduled trips / day"
        value={`${Math.round(stats.avgScheduled)}`}
        unit="/day"
        delta={statDelta({
          delta: scheduledDelta,
          negligible: 1,
          magnitude: `${scheduledDelta > 0 ? '+' : ''}${Math.round(scheduledDelta)}`,
          words: WORDS,
          detail: halvesDetail(
            stats.scheduledBefore,
            stats.scheduledAfter,
            (value) => `${Math.round(value)}/day`
          ),
        })}
      />
      {Number.isFinite(stats.delivered) && (
        <StatCard
          label="Service delivered"
          value={formatShare(stats.delivered)}
          unit="of trips"
          delta={statDelta({
            delta: deliveredDelta,
            negligible: 0.005,
            magnitude: formatPoints(deliveredDelta),
            words: WORDS,
            detail: halvesDetail(stats.deliveredBefore, stats.deliveredAfter, formatShare),
          })}
        />
      )}
      <StatCard
        label={`Peak ${PERIOD_NOUNS[agg]}`}
        value={stats.peakScheduled != null ? `${Math.round(stats.peakScheduled)}` : '—'}
        unit="trips scheduled"
      />
    </StatCardGrid>
  );
};
