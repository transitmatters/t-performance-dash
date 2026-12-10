import { Link } from '../../../common/components/general/Link';
import { useIsEmbed } from '../../../common/utils/router';
import { useSpeedMapRouteHref } from '../useBusSpeedParams';
import type { LeaderboardMetricConfig } from '../types';
import type { LeaderboardScale, RankedBusRoute } from '../utils';
import { LeaderboardBar } from './LeaderboardBar';

// Every row is a subgrid of the list's, so the details, bars and figures line up down the list
// however long each one is. On phones the detail sits under the figure and the bar is left off,
// where a long route name leaves no room beside them.
const ROW = 'col-span-full grid grid-cols-subgrid items-center px-2 py-2 text-sm';

interface FigureProps {
  entry: RankedBusRoute;
  metric: LeaderboardMetricConfig;
  scale?: LeaderboardScale;
}

/** A row's figure, with what it comes from and its bar beside it: three columns, or one on phones. */
const Figure = ({ entry, metric, scale }: FigureProps) => (
  <span className="flex flex-col items-end text-right sm:contents">
    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      {entry.detail}
    </span>
    {scale ? (
      <LeaderboardBar value={entry.value} scale={scale} metric={metric} />
    ) : (
      <span className="hidden sm:block" />
    )}
    <span className="font-semibold text-foreground tabular-nums max-sm:order-first">
      {metric.format(entry.value)}
    </span>
  </span>
);

interface BusSpeedRouteLeaderboardProps {
  data: RankedBusRoute[];
  metric: LeaderboardMetricConfig;
  /** False for routes listed without a rank, such as those a metric sets aside. */
  numbered?: boolean;
  /** Every route on the list pooled into one, pinned above it to read the routes against. */
  systemWide?: { entry: RankedBusRoute; label: string };
  /** Draws each figure as a bar on this scale (see leaderboardScale). */
  scale?: LeaderboardScale;
}

export const BusSpeedRouteLeaderboard = ({
  data,
  metric,
  numbered = true,
  systemWide,
  scale,
}: BusSpeedRouteLeaderboardProps) => {
  const speedMapHref = useSpeedMapRouteHref();
  // An embed opens the dashboard beside the article rather than inside its frame.
  const isEmbed = useIsEmbed();

  return (
    <div className="grid grid-cols-[auto_1fr_auto] gap-x-3 sm:grid-cols-[auto_1fr_auto_auto_auto]">
      {systemWide && (
        <div className={`${ROW} rounded-md bg-muted`}>
          <span className="col-span-2 font-medium text-foreground">{systemWide.label}</span>
          <Figure entry={systemWide.entry} metric={metric} scale={scale} />
        </div>
      )}
      <ol className="col-span-full grid grid-cols-subgrid divide-y divide-border">
        {data.map((entry, index) => (
          <li key={entry.route} className="col-span-full grid grid-cols-subgrid">
            <Link
              href={speedMapHref(entry.route)}
              className={`${ROW} hover:bg-muted`}
              {...(isEmbed && { target: '_blank', rel: 'noopener' })}
            >
              {/* Kept when unnumbered, so the routes line up with a ranked list above. */}
              <span className="w-5 text-right text-muted-foreground tabular-nums">
                {numbered ? index + 1 : null}
              </span>
              <span className="font-semibold text-foreground">Route {entry.route}</span>
              <Figure entry={entry} metric={metric} scale={scale} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
};
