'use client';

import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useDateRange, useLinePage } from '../../common/hooks/usePageParams';
import { useReliabilityData } from '../../common/api/hooks/reliability';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { BusDataNotice } from '../../common/components/notices/BusDataNotice';
import { DataNotes } from '../../common/components/notices/DataNotes';
import { Notice } from '../../common/components/notices/Notice';
import { getBusRouteDataIds, getFrequentBusRouteIds } from '../../common/constants/lines';
import { SUBWAY_LINES } from '../../common/types/lines';
import { getSpeedGraphConfig } from '../speed/constants/speeds';
import { TheRideReliability } from './TheRideReliability';
import { CommuterRailReliability } from './CommuterRailReliability';
import { HeadwayReliability } from './HeadwayReliability';
import { ExcessTripTime } from './ExcessTripTime';
import { BusTripsDropped } from './BusTripsDropped';
import { hasExcessTripTime } from './excessTripTimeUtils';

// "commuter-rail" asks the API for every commuter rail route combined
const ALL_COMMUTER_RAIL = 'commuter-rail';

export function ReliabilityDetails() {
  const { line, crRoute, busRoute } = useLinePage();
  const { startDate, endDate } = useDateRange();
  const isRide = line === 'line-RIDE';
  const isBus = line === 'line-bus';
  const isSubway = SUBWAY_LINES.includes(line);
  // Grouped labels (e.g. 114/116/117) are summed server-side across their route_ids
  const busRouteIds = isBus && busRoute ? getBusRouteDataIds(busRoute) : [];
  const routeId = isRide
    ? 'RIDE'
    : isSubway
      ? line
      : isBus
        ? busRouteIds.join(',')
        : (crRoute ?? ALL_COMMUTER_RAIL);
  // By label, as on the Overview, so 110-legacy isn't counted as frequent because 110 is now.
  const isFrequentBus = busRoute ? getFrequentBusRouteIds(busRoute).length > 0 : false;
  const { agg } = useMemo(
    () => getSpeedGraphConfig(dayjs(startDate), dayjs(endDate)),
    [startDate, endDate]
  );

  const reliability = useReliabilityData({
    route_id: routeId,
    start_date: startDate,
    end_date: endDate,
    agg,
  });

  const props = { reliability, agg, startDate, endDate };

  return (
    <>
      <ChartPageDiv>
        {isBus && busRoute && !isFrequentBus && (
          <Notice title={`Route ${busRoute} isn’t a frequent bus route`}>
            <p>
              Riders on less frequent routes tend to plan around the timetable rather than turn up
              and wait, so gaps between buses matter less to them than whether each bus is on time,
              which this page doesn’t measure.
            </p>
          </Notice>
        )}
        {isSubway || isBus ? (
          <HeadwayReliability line={line} {...props} />
        ) : isRide ? (
          <TheRideReliability {...props} />
        ) : (
          <CommuterRailReliability {...props} />
        )}
        {isBus && busRouteIds.length > 0 && (
          <BusTripsDropped
            route={busRouteIds.join(',')}
            agg={agg}
            startDate={startDate}
            endDate={endDate}
          />
        )}
        {hasExcessTripTime(line) && (
          <ExcessTripTime line={line} agg={agg} startDate={startDate} endDate={endDate} />
        )}
        <DataNotes>
          {isSubway ? (
            <>
              <p>
                A headway is the time between one train leaving a station and the next. We measure
                every headway at every station except the terminals, from the arrival and departure
                records for each stop, and compare it with the scheduled headway at that time of
                day. Where branches share track, trains from every branch count together, since
                riders there can take any of them.
              </p>
              <p>
                Every headway falls in one of five groups, by how it compared with the scheduled
                headway: bunched (half of it or less), short (50–75%), on time (75–125%), long
                (125–150%), and long gap (150% or more). Each share is every matching headway at
                every station divided by all of them, added up over the period rather than averaged
                from daily percentages. On time is the measure the home page judges each line on.
              </p>
              {hasExcessTripTime(line) && (
                <p>
                  Excess trip time is published by the MBTA on its open data portal, from January
                  2022, as the standard its Service Delivery Policy holds the Red, Orange and Blue
                  Lines to. The MBTA estimates each rider’s origin, destination and train from fare
                  taps. A rider’s wait is half the gap between the trains they arrived between, and
                  their time on board is the average for that part of the day. Both are compared
                  with a baseline: the fastest monthly median run time since 2021 and the wait the
                  best schedule for the fleet would give. Some days are missing, and the MBTA may
                  revise recent weeks.
                </p>
              )}
            </>
          ) : isBus ? (
            <>
              <p>
                A headway is the time between one bus and the next on the same route and direction.
                We measure every headway at the route’s timepoints (the stops the schedule sets
                times for) from the MBTA’s LAMP trip data, and compare it with the scheduled headway
                at that time of day. The first and last stops are left out: buses are often held at
                the start of the route to even out gaps, and nobody boards at the end.
              </p>
              <p>
                Only buses on the same route count, so where several routes share a street, a bus on
                another route doesn’t fill the gap. Combined pages such as 114/116/117 add up each
                route’s headways. The groups (bunched to long gap) are the same as on the subway.
                The MBTA’s LAMP trip data starts on December 24, 2025.
              </p>
              <p>
                A trip counts as dropped when it was scheduled but the MBTA’s LAMP trip data
                recorded none of its stops. A bus running with its tracking off looks the same, so
                this is an estimate. Some dropped trips were excused by the MBTA (a waiver); when
                few of a route’s do, we flag that some may be tracking gaps. The share is pooled
                over every trip in the dates shown, as on the home page and the Rankings page.
              </p>
              <BusDataNotice />
            </>
          ) : isRide ? (
            <>
              <p>
                Daily trip counts published by the MBTA on its open data portal. From September 2025
                the MBTA reports requests, no-shows and missed trips alongside completed and on-time
                trips; earlier history (back to July 2014) only has completed and on-time trips. No
                reliability data was published for August 2025.
              </p>
              <p>
                "On time" is the share of completed trips that picked up on time, which can be
                compared across the whole history. The MBTA’s own on-time performance figure also
                counts rider no-shows as on time and missed trips as late, so it’s shown separately
                from January 2026, when those counts start.
              </p>
            </>
          ) : (
            <>
              <p>
                Daily on-time and cancellation counts by line, published by the MBTA on its open
                data portal. Branches that share a line, such as Fall River and New Bedford or
                trains running via the Fairmount Line, are counted under their line. The data is
                updated monthly, so the latest weeks may be missing.
              </p>
              <p>
                A train is on time if it reaches its last stop no more than 5 minutes after the
                scheduled time, the standard in the MBTA’s Service Delivery Policy. Only the last
                stop is checked, so a train that runs late along the way but makes up the time still
                counts as on time. A cancelled train counts as not on time.
              </p>
              <p>
                The share of trains cancelled is out of every scheduled train, cancelled ones
                included, the same measure as the home page’s Dropped trips column.
              </p>
              <p>
                Peak trains are weekday trains that reach their Boston terminal between 6 and 10 AM,
                or leave Boston between 3:30 and 7 PM. Every other train, including all weekend
                trains, is off-peak.
              </p>
            </>
          )}
        </DataNotes>
      </ChartPageDiv>
    </>
  );
}
