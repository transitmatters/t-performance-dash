'use client';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useBusSpeedLeaderboard } from '../../../common/api/hooks/busTripMetrics';
import { ChartPlaceHolder } from '../../../common/components/graphics/ChartPlaceHolder';
import { NoDataNotice } from '../../../common/components/notices/NoDataNotice';
import type { LeaderboardMetricConfig, Period } from '../types';
import {
  groupLeaderboardByBusRoute,
  leaderboardScale,
  periodDateRange,
  poolSystemWide,
  rankAndSetAside,
  systemWideFigure,
} from '../utils';
import { BusSpeedRouteLeaderboard } from './BusSpeedRouteLeaderboard';
import { LeaderboardFooter } from './LeaderboardFooter';
import { LeaderboardSkeleton } from './LeaderboardSkeleton';

const LEADERBOARD_PREVIEW_SIZE = 25;
// The backend caches the full ranked list regardless of the requested limit (see
// bus_speed_leaderboard's docstring), so fetching its max up front is free -- it lets "Show
// all" expand instantly from data already in hand instead of firing a second request. It also
// has to cover every raw route_id, since they're grouped into curated labels client-side.
const LEADERBOARD_FETCH_LIMIT = 200;

interface BusSpeedRouteLeaderboardSectionProps {
  date: string | undefined;
  period: Period;
  metric: LeaderboardMetricConfig;
  frequentRoutesOnly: boolean;
  /** Lists this many routes and no more, for an embed: no "Show all", and nothing set aside. */
  limit?: number;
  /** The card's link and embed buttons, for the row under the list. */
  actions?: ReactNode;
}

export const BusSpeedRouteLeaderboardSection = ({
  date,
  period,
  metric,
  frequentRoutesOnly,
  limit,
  actions,
}: BusSpeedRouteLeaderboardSectionProps) => {
  const [showAll, setShowAll] = useState(false);

  const dateRange = date ? periodDateRange(date, period) : undefined;
  const leaderboard = useBusSpeedLeaderboard(
    { ...dateRange, limit: LEADERBOARD_FETCH_LIMIT },
    Boolean(dateRange)
  );

  if (!date || !dateRange) return <p>Select a date to load the rankings.</p>;
  if (leaderboard.isError) return <ChartPlaceHolder query={leaderboard} />;
  if (!leaderboard.data)
    return <LeaderboardSkeleton variant="route" rows={limit ?? LEADERBOARD_PREVIEW_SIZE} />;

  const grouped = groupLeaderboardByBusRoute(leaderboard.data, dateRange.end_date);
  const routes = frequentRoutesOnly ? grouped.filter((entry) => entry.isFrequentRoute) : grouped;
  if (routes.length < 1) return <NoDataNotice isLineMetric />;
  // Sorted here rather than by the API, which only knows speed.
  const { ranked, setAside } = rankAndSetAside(routes, metric);
  const emptyNotice = <NoDataNotice isLineMetric filtered message={metric.emptyMessage} />;
  if (ranked.length < 1 && setAside.length < 1) return emptyNotice;

  const hasMore = limit === undefined && ranked.length > LEADERBOARD_PREVIEW_SIZE;
  const visible = ranked.slice(0, limit ?? (showAll ? ranked.length : LEADERBOARD_PREVIEW_SIZE));
  const systemWide = systemWideFigure(
    poolSystemWide(leaderboard.data, routes, dateRange.end_date),
    metric
  );
  const scale = leaderboardScale([...ranked, ...setAside], systemWide?.value);

  return (
    <>
      {ranked.length > 0 ? (
        <BusSpeedRouteLeaderboard
          data={visible}
          metric={metric}
          systemWide={
            systemWide && {
              entry: systemWide,
              label: frequentRoutesOnly ? 'All frequent bus routes' : 'All MBTA bus routes',
            }
          }
          scale={scale}
        />
      ) : (
        emptyNotice
      )}
      <LeaderboardFooter
        showAllLabel={
          hasMore
            ? showAll
              ? `Show top ${LEADERBOARD_PREVIEW_SIZE}`
              : `Show all ${ranked.length} routes`
            : undefined
        }
        onToggleShowAll={() => setShowAll(!showAll)}
        actions={actions}
      />
      {limit === undefined && metric.setAside && setAside.length > 0 && (
        <section className="mt-2 flex flex-col gap-1 border-t border-border pt-4">
          <h3 className="text-base font-medium text-foreground">{metric.setAside.title}</h3>
          <p className="text-sm text-muted-foreground">{metric.setAside.description}</p>
          <BusSpeedRouteLeaderboard
            data={setAside}
            metric={metric}
            numbered={false}
            scale={scale}
          />
        </section>
      )}
      {metric.note && <p className="text-xs text-muted-foreground">{metric.note}</p>}
    </>
  );
};
