'use client';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { BusSpeedDataUnavailableError } from '../../../common/api/busSpeedSegments';
import { useBusSpeedSegmentLeaderboard } from '../../../common/api/hooks/busSpeedSegments';
import { ChartPlaceHolder } from '../../../common/components/graphics/ChartPlaceHolder';
import { NoDataNotice } from '../../../common/components/notices/NoDataNotice';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../common/components/ui/select';
import { Skeleton } from '../../../common/components/ui/skeleton';
import { FREQUENT_BUS_ROUTE_IDS } from '../../../common/constants/lines';
import { getBusRouteGroup } from '../../../common/utils/stations';
import type { BusSpeedSegmentLeaderboardEntry, DayType, Period, TimeBand } from '../types';
import { isKeyedByBand, isKeyedByDayType, selectSegmentLeaderboardEntries } from '../utils';
import { BusSpeedSegmentLeaderboard } from './BusSpeedSegmentLeaderboard';
import { BusSpeedSegmentMapDialog } from './BusSpeedSegmentMapDialog';
import { LeaderboardFooter } from './LeaderboardFooter';
import { LeaderboardSkeleton } from './LeaderboardSkeleton';
import { useSegmentRoute } from '../useBusSpeedParams';

const FREQUENT_BUS_ROUTES = new Set(FREQUENT_BUS_ROUTE_IDS);
const LEADERBOARD_PREVIEW_SIZE = 50;
const ALL_ROUTES = 'all';

interface BusSpeedSegmentLeaderboardSectionProps {
  date: string | undefined;
  period: Period;
  dayType: DayType;
  timeBand: TimeBand;
  frequentRoutesOnly: boolean;
  /**
   * Lists this many segments and no more, for an embed: every route, no "Show all", and rows that
   * don't open a map.
   */
  limit?: number;
  /** The card's link and embed buttons, for the row under the list. */
  actions?: ReactNode;
}

export const BusSpeedSegmentLeaderboardSection = ({
  date,
  period,
  dayType,
  timeBand,
  frequentRoutesOnly,
  limit,
  actions,
}: BusSpeedSegmentLeaderboardSectionProps) => {
  const [showAll, setShowAll] = useState(false);
  const segmentRoute = useSegmentRoute();
  const [selectedSegment, setSelectedSegment] = useState<
    BusSpeedSegmentLeaderboardEntry | undefined
  >();

  const leaderboard = useBusSpeedSegmentLeaderboard({ date, period }, Boolean(date));

  // Every route with at least one segment in this date's file, across every day type/time
  // band rather than just the currently selected one, so the dropdown's options don't
  // shuffle around as those change. Options are curated BusRoute labels (SL4/SL5 rather than
  // SL4 and SL5) to match the sidebar route picker; rows themselves stay per route_id, since
  // per-branch segment medians can't be merged.
  const availableRoutes = useMemo(() => {
    if (!leaderboard.data || !date) return [];
    const allEntries: BusSpeedSegmentLeaderboardEntry[] =
      period === 'daily'
        ? isKeyedByBand(leaderboard.data)
          ? Object.values(leaderboard.data).flat()
          : []
        : isKeyedByDayType(leaderboard.data)
          ? Object.values(leaderboard.data).flatMap((byBand) => Object.values(byBand).flat())
          : [];
    const routes = new Set(allEntries.map((entry) => getBusRouteGroup(entry.route_id, date)));
    return [...routes].toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  }, [leaderboard.data, period, date]);
  // Kept in the URL so links and embeds carry it. A route with no segments in this file, as in a
  // stale link, lists every route instead.
  const routeFilter =
    segmentRoute.value && availableRoutes.includes(segmentRoute.value)
      ? segmentRoute.value
      : ALL_ROUTES;

  const renderList = () => {
    if (!date) return <p>Select a date to load the rankings.</p>;
    if (leaderboard.isLoading)
      return (
        <>
          {/* The running-speed note: four lines on a phone, two on wider screens. */}
          <div className="flex h-16 flex-col justify-around sm:h-8">
            <Skeleton className="h-2.5 w-full" />
            <Skeleton className="h-2.5 w-full" />
            <Skeleton className="h-2.5 w-full sm:w-2/3" />
            <Skeleton className="h-2.5 w-1/2 sm:hidden" />
          </div>
          <LeaderboardSkeleton variant="segment" rows={limit ?? LEADERBOARD_PREVIEW_SIZE} />
        </>
      );
    // A date with no published file isn't a failure, it's just outside coverage.
    if (leaderboard.error instanceof BusSpeedDataUnavailableError)
      return <NoDataNotice isLineMetric />;
    if (leaderboard.isError || !leaderboard.data) return <ChartPlaceHolder query={leaderboard} />;

    // Entries are pre-filtered server-side to >=20 traversals in this slice, so a thin time
    // band (early_am/late_night especially, on a single day) can come back genuinely empty
    // rather than always ~500 rows. The frequent/route filters below only narrow that capped
    // slice, which is why it runs so much deeper than the 50 rows shown at first.
    const bandEntries = selectSegmentLeaderboardEntries(
      leaderboard.data,
      period,
      dayType,
      timeBand
    );
    const frequentFiltered = frequentRoutesOnly
      ? bandEntries.filter((entry) => FREQUENT_BUS_ROUTES.has(entry.route_id))
      : bandEntries;
    const entries =
      routeFilter === ALL_ROUTES
        ? frequentFiltered
        : frequentFiltered.filter(
            (entry) => getBusRouteGroup(entry.route_id, date) === routeFilter
          );
    if (entries.length < 1) return <NoDataNotice isLineMetric />;

    const hasMore = limit === undefined && entries.length > LEADERBOARD_PREVIEW_SIZE;
    const visible = entries.slice(
      0,
      limit ?? (showAll ? entries.length : LEADERBOARD_PREVIEW_SIZE)
    );
    // Files from before the running-speed change rank arrival to arrival, every section included.
    const isRunningSpeed = entries.some((entry) => entry.p50_running_speed_mph != null);

    return (
      <>
        {isRunningSpeed && (
          <p className="text-xs text-muted-foreground">
            Ranked by running speed, from pulling away to pulling in, so time at stops isn’t
            counted. Sections too short to time aren’t ranked, and nor are the first and last
            sections of most trips, whose running speeds are the least certain.
          </p>
        )}
        <BusSpeedSegmentLeaderboard
          data={visible}
          onSelectSegment={limit === undefined ? setSelectedSegment : undefined}
        />
        <LeaderboardFooter
          showAllLabel={
            hasMore
              ? showAll
                ? `Show top ${LEADERBOARD_PREVIEW_SIZE}`
                : `Show all ${entries.length} segments`
              : undefined
          }
          onToggleShowAll={() => setShowAll(!showAll)}
          actions={actions}
        />
      </>
    );
  };

  return (
    <>
      {/* Holds the route filter's place while it loads, so the list doesn't shift down under it. */}
      {limit === undefined && leaderboard.isLoading && <Skeleton className="h-7 w-36 self-start" />}
      {limit === undefined && availableRoutes.length > 0 && (
        <div className="flex items-center gap-2 self-start text-sm">
          <span className="text-muted-foreground">Route</span>
          <Select
            value={routeFilter}
            onValueChange={(next) => segmentRoute.setValue(next === ALL_ROUTES ? undefined : next)}
          >
            <SelectTrigger size="sm" aria-label="Route">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_ROUTES}>All routes</SelectItem>
              {availableRoutes.map((busRoute) => (
                <SelectItem key={busRoute} value={busRoute}>
                  {busRoute}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {renderList()}
      <BusSpeedSegmentMapDialog
        entry={selectedSegment}
        date={date}
        period={period}
        dayType={dayType}
        timeBand={timeBand}
        onClose={() => setSelectedSegment(undefined)}
      />
    </>
  );
};
