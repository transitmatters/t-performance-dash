import { Link } from '../../../common/components/general/Link';
import { useSpeedMapRouteHref } from '../useBusSpeedParams';
import type { LeaderboardMetricConfig } from '../types';
import type { RankedBusRoute } from '../utils';

interface FigureProps {
  entry: RankedBusRoute;
  metric: LeaderboardMetricConfig;
}

/** A row's figure, with what it comes from beside it. */
const Figure = ({ entry, metric }: FigureProps) => (
  // The detail sits under the figure on phones, where a long route name leaves no room beside it.
  <span className="flex flex-col items-end text-right sm:flex-row sm:items-baseline sm:gap-3">
    <span className="font-semibold text-foreground tabular-nums sm:order-last sm:min-w-12">
      {metric.format(entry.value)}
    </span>
    {entry.detail && (
      <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {entry.detail}
      </span>
    )}
  </span>
);

interface BusSpeedRouteLeaderboardProps {
  data: RankedBusRoute[];
  metric: LeaderboardMetricConfig;
  /** False for routes listed without a rank, such as those a metric sets aside. */
  numbered?: boolean;
  /** Every route on the list pooled into one, pinned above it to read the routes against. */
  systemWide?: { entry: RankedBusRoute; label: string };
}

export const BusSpeedRouteLeaderboard = ({
  data,
  metric,
  numbered = true,
  systemWide,
}: BusSpeedRouteLeaderboardProps) => {
  const speedMapHref = useSpeedMapRouteHref();

  return (
    <div className="flex flex-col">
      {systemWide && (
        <div className="flex items-center justify-between gap-4 rounded-md bg-muted px-2 py-2 text-sm">
          <span className="font-medium text-foreground">{systemWide.label}</span>
          <Figure entry={systemWide.entry} metric={metric} />
        </div>
      )}
      <ol className="flex flex-col divide-y divide-border">
        {data.map((entry, index) => (
          <li key={entry.route}>
            <Link
              href={speedMapHref(entry.route)}
              className="flex items-center justify-between gap-4 px-2 py-2 text-sm hover:bg-muted"
            >
              <span className="flex items-center gap-3">
                {/* Kept when unnumbered, so the routes line up with a ranked list above. */}
                <span className="-ml-2 w-5 text-right text-muted-foreground">
                  {numbered ? index + 1 : null}
                </span>
                <span className="font-semibold text-foreground">Route {entry.route}</span>
              </span>
              <Figure entry={entry} metric={metric} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
};
