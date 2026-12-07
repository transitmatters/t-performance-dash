'use client';

import { ErrorBoundary } from 'react-error-boundary';
import {
  useBusDwellsUrl,
  useBusSpeedSegmentsHasFreeFlow,
  useBusSpeedSegmentsUrl,
} from '../../common/api/hooks/busSpeedSegments';
import { BusSpeedDataUnavailableError } from '../../common/api/busSpeedSegments';
import { CopyLinkButton } from '../../common/components/buttons/CopyLinkButton';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { ErrorNotice } from '../../common/components/notices/ErrorNotice';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { getBusRouteDataIds } from '../../common/constants/lines';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import { Skeleton } from '../../common/components/ui/skeleton';
import { useLinePage, useSingleDate } from '../../common/hooks/usePageParams';
import { BusRouteDelayCard } from './BusRouteDelayCard';
import { BusSpeedDataNotes } from './BusSpeedDataNotes';
import { ALL_ROUTES, TIME_BANDS } from './constants';
import { InProgressBadge } from './InProgressBadge';
import { BusSpeedLegend } from './map/BusSpeedLegend';
import { BusSpeedMapViewLazy as BusSpeedMapView } from './map/BusSpeedMapViewLazy';
import { RetiredRouteNotice, serviceEndBefore } from './RetiredRouteNotice';
import {
  useColorBy,
  useDayType,
  useDirection,
  useDirectionAndDays,
  useRouteId,
  useShownPeriod,
  useSpeedMeasureChoice,
  useTimeBand,
} from './useBusSpeedParams';

export function BusSpeedMapDetails() {
  const { busRoute } = useLinePage();
  const { date } = useSingleDate();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const { value: direction } = useDirection();
  const { value: routeId } = useRouteId(busRoute ? getBusRouteDataIds(busRoute) : []);

  const segments = useBusSpeedSegmentsUrl({ date, period, timeBand });
  const { data: pmtilesUrl } = segments;
  // Null for an archive from before dwell had a layer of its own. Read as running speeds until
  // that's known, as every archive from here on is.
  const { data: dwellsUrl } = useBusDwellsUrl({ date, period, timeBand });
  // Delay needs free-flow times, which archives from before mbta-performance#166 don't have. For
  // those the toggle is hidden and the map stays on speed, keeping the choice for the next date
  // that has them.
  const colorBy = useColorBy();
  const { data: hasFreeFlow } = useBusSpeedSegmentsHasFreeFlow(pmtilesUrl);
  const shownColorBy = hasFreeFlow ? colorBy.value : 'speed';
  const { measure, choice: speedChoice, onArchiveFields } = useSpeedMeasureChoice(pmtilesUrl);
  // Delay is running time against light traffic, so while it's shown the map and its popups read
  // running speed, and the choice of speed is put away until the map is back on speed.
  const shownMeasure = shownColorBy === 'delay' && measure ? 'running' : measure;

  const band = TIME_BANDS.find(({ key }) => key === timeBand);
  const directionAndDays = useDirectionAndDays();
  const summary = [
    directionAndDays,
    band && (band.key === 'all_day' ? band.label : `${band.label}, ${band.hours}`),
  ]
    .filter(Boolean)
    .join(' · ');
  // Each route of a combined route like SL4/SL5, unless the header narrows it to one. The ids the
  // data is filed under, so a retired route like 60/65-legacy finds its trips.
  const routeIds =
    routeId === ALL_ROUTES ? (busRoute ? getBusRouteDataIds(busRoute) : []) : [routeId];

  const mapBox = 'h-[28rem] w-full overflow-hidden rounded-sm md:h-[36rem]';

  const renderBody = () => {
    const serviceEnd = serviceEndBefore(busRoute, date, period);
    if (serviceEnd) return <RetiredRouteNotice serviceEnd={serviceEnd} period={period} />;
    if (segments.isLoading) return <Skeleton className={mapBox} />;
    // A date with no published file isn't a failure, it's just outside coverage.
    if (segments.error instanceof BusSpeedDataUnavailableError)
      return <NoDataNotice isLineMetric />;
    if (segments.isError || !pmtilesUrl) return <ChartPlaceHolder query={segments} />;

    return (
      <>
        <div className={mapBox}>
          {/* A browser without usable WebGL throws while rendering the map rather than in a
            query, which would otherwise take the whole page down with it. */}
          <ErrorBoundary fallbackRender={() => <ErrorNotice />}>
            <BusSpeedMapView
              pmtilesUrl={pmtilesUrl}
              dwellsUrl={dwellsUrl ?? undefined}
              period={period}
              dayType={dayType}
              timeBand={timeBand}
              direction={direction}
              // Narrowed to one route of a combined route like SL4/SL5 by the header's Route filter.
              routeFilter={routeId === ALL_ROUTES ? busRoute : routeId}
              colorBy={shownColorBy}
              speedMeasure={shownMeasure}
              onArchiveFields={onArchiveFields}
            />
          </ErrorBoundary>
        </div>
        {/* Only with a map to read it against, not under "No data available". */}
        <BusSpeedLegend
          hasDwells={typeof dwellsUrl === 'string'}
          measure={shownMeasure}
          speedChoice={shownColorBy === 'delay' ? undefined : speedChoice}
          colorBy={shownColorBy}
          colorByChoice={hasFreeFlow ? colorBy : undefined}
        />
      </>
    );
  };

  return (
    <>
      <ChartPageDiv>
        <WidgetDiv>
          <WidgetTitle
            title={
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {summary}
                <InProgressBadge date={date} period={period} />
              </span>
            }
            action={<CopyLinkButton />}
          />
          <div className="flex flex-col gap-3">{renderBody()}</div>
        </WidgetDiv>
        {!serviceEndBefore(busRoute, date, period) && (
          <BusRouteDelayCard
            date={date}
            period={period}
            dayType={dayType}
            direction={direction}
            routeIds={routeIds}
          />
        )}
        <BusSpeedDataNotes />
      </ChartPageDiv>
    </>
  );
}
