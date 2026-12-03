'use client';
import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useDateRange, useLinePage } from '../../common/hooks/usePageParams';
import { useScheduledService } from '../../common/api/hooks/service';
import { useBusTripMetrics } from '../../common/api/hooks/busTripMetrics';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { BusDataNotice } from '../../common/components/notices/BusDataNotice';
import { DataNotes } from '../../common/components/notices/DataNotes';
import { Notice } from '../../common/components/notices/Notice';
import { TrackingGapNotice } from '../../common/components/notices/TrackingGapNotice';
import { Widget } from '../../common/components/widgets';
import { getBusRouteDataIds } from '../../common/constants/lines';
import { useChartToggle } from '../../common/hooks/useChartToggle';
import { mayIncludeTrackingGaps } from '../../common/utils/busTripCounts';
import { getSpeedGraphConfig } from '../speed/constants/speeds';
import { BusServiceGraph } from './BusServiceGraph';
import { BusServiceStats } from './BusServiceStats';
import { DailyServiceHistogram } from './DailyServiceHistogram';
import { SERVICE_DAY_OPTIONS } from './embed';
import {
  BUS_TRIP_COUNTS_START_DATE,
  getBusServicePeriods,
  getBusServiceStats,
  PERIOD_NOUNS,
} from './utils/busService';

/** A bus route's Service page: scheduled trips from the GTFS schedule, and the ones LAMP saw run. */
export function BusServiceDetails() {
  const { busRoute } = useLinePage();
  const { startDate, endDate } = useDateRange();
  const { value: dayKind, control: dayKindControl } = useChartToggle(
    'weekday',
    SERVICE_DAY_OPTIONS,
    { paramKey: 'day' }
  );
  const { agg } = useMemo(
    () => getSpeedGraphConfig(dayjs(startDate), dayjs(endDate)),
    [startDate, endDate]
  );
  // Grouped labels (e.g. 17/19, the Silver Line) are summed server-side across their route_ids
  const routeIds = busRoute ? getBusRouteDataIds(busRoute).join(',') : '';

  const scheduledService = useScheduledService(
    { start_date: startDate, end_date: endDate, route_id: routeIds, agg },
    Boolean(routeIds)
  );
  const countsInRange = endDate >= BUS_TRIP_COUNTS_START_DATE;
  const tripMetrics = useBusTripMetrics(
    { route: routeIds, agg, start_date: startDate, end_date: endDate },
    Boolean(routeIds) && countsInRange
  );

  const periods = useMemo(
    () =>
      scheduledService.data
        ? getBusServicePeriods(scheduledService.data, tripMetrics.data ?? [], agg)
        : [],
    [scheduledService.data, tripMetrics.data, agg]
  );
  const stats = useMemo(() => getBusServiceStats(periods), [periods]);
  // Before the counts start there's nothing to wait for, and no request is made.
  const tripsReady = countsInRange ? [scheduledService, tripMetrics] : [scheduledService];

  return (
    <ChartPageDiv>
      {Number.isFinite(stats.avgScheduled) && <BusServiceStats stats={stats} agg={agg} />}
      <Widget
        title="Daily trips"
        subtitle={
          agg === 'daily'
            ? 'Scheduled, and run (est.)'
            : `Scheduled, and run (est.), on the typical day of each ${PERIOD_NOUNS[agg]}`
        }
        ready={tripsReady}
      >
        <div className="flex flex-col gap-y-4">
          <BusServiceGraph periods={periods} agg={agg} startDate={startDate} endDate={endDate} />
          {startDate < BUS_TRIP_COUNTS_START_DATE && (
            <Notice>
              <p>
                Trips run are counted from December 24, 2025, when the MBTA&apos;s LAMP bus data
                starts. Before then, only the schedule is shown.
              </p>
            </Notice>
          )}
          {mayIncludeTrackingGaps(stats.totals) && (
            <TrackingGapNotice dropped={stats.totals.dropped} waived={stats.totals.waived} />
          )}
        </div>
      </Widget>
      <Widget
        title="Scheduled service by hour"
        subtitle="Trips, both directions"
        ready={[scheduledService]}
        action={dayKindControl}
      >
        <DailyServiceHistogram
          scheduledService={scheduledService.data!}
          dayKind={dayKind}
          unit="trips"
        />
      </Widget>
      <DataNotes>
        <p>
          Scheduled trips come from the MBTA&apos;s published GTFS schedules: every trip the route
          was scheduled to run that day, in both directions. For a week or month, the chart shows
          its median day, as the subway Service pages do. Combined pages such as 17/19 add up each
          route&apos;s trips.
        </p>
        <p>
          Trips run are an estimate from the MBTA&apos;s LAMP bus data, which starts on December 24,
          2025. A scheduled trip counts as dropped when LAMP recorded none of its stops, the same
          measure as the Reliability page&apos;s Trips dropped. A bus running with its tracking off
          looks the same, so the estimate can run a little low. For a week or month, the typical
          day&apos;s scheduled trips are reduced by the share of that period&apos;s trips dropped,
          and Service delivered is pooled over every trip in the dates shown.
        </p>
        <p>
          The by-hour chart compares the first and last typical day of each kind in the dates shown,
          skipping holidays where it can. Hovering shows the headway each hour&apos;s trips give in
          each direction, assuming they&apos;re split evenly between the two.
        </p>
        <BusDataNotice />
      </DataNotes>
    </ChartPageDiv>
  );
}
