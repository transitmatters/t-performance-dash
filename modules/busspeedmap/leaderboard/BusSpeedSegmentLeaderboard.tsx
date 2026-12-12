import { getBusRouteDisplayName } from '../../../common/constants/lines';
import type { BusSpeedSegmentLeaderboardEntry } from '../types';
import { formatSegmentSpeed, segmentDistanceAndTime } from '../utils';

interface BusSpeedSegmentLeaderboardProps {
  data: BusSpeedSegmentLeaderboardEntry[];
  /** Opens a segment on a map. Without it, as in an embed, rows aren't buttons. */
  onSelectSegment?: (entry: BusSpeedSegmentLeaderboardEntry) => void;
}

const ROW = 'flex w-full items-center justify-between gap-4 py-2 text-left text-sm';

const SegmentRow = ({ entry, rank }: { entry: BusSpeedSegmentLeaderboardEntry; rank: number }) => (
  <>
    <span className="flex items-start gap-3">
      <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">{rank}</span>
      <span className="flex flex-col">
        <span>
          <span className="font-semibold text-foreground">
            Route {getBusRouteDisplayName(entry.route_id)}
          </span>
          <span className="text-muted-foreground">
            {' '}
            · {entry.direction_id === 1 ? 'Inbound' : 'Outbound'}
          </span>
        </span>
        <span className="text-muted-foreground">
          {entry.from_stop_name} → {entry.to_stop_name}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          Median of {entry.n_traversals} trips
          {entry.n_interpolated > 0 && `, ${entry.n_interpolated} with an interpolated stop time`}
        </span>
      </span>
    </span>
    <span className="flex shrink-0 flex-col items-end">
      <span className="figure text-foreground">{formatSegmentSpeed(entry)}</span>
      {segmentDistanceAndTime(entry) && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {segmentDistanceAndTime(entry)}
        </span>
      )}
    </span>
  </>
);

export const BusSpeedSegmentLeaderboard = ({
  data,
  onSelectSegment,
}: BusSpeedSegmentLeaderboardProps) => {
  return (
    <ol className="flex flex-col divide-y divide-border">
      {data.map((entry, index) => (
        <li
          key={`${entry.route_id}-${entry.direction_id}-${entry.from_stop_name}-${entry.to_stop_name}`}
        >
          {onSelectSegment ? (
            <button
              type="button"
              onClick={() => onSelectSegment(entry)}
              className={`${ROW} hover:bg-muted`}
            >
              <SegmentRow entry={entry} rank={index + 1} />
            </button>
          ) : (
            <div className={ROW}>
              <SegmentRow entry={entry} rank={index + 1} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
};
