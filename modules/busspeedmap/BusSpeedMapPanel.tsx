import { ErrorBoundary } from 'react-error-boundary';
import {
  useBusDwellsUrl,
  useBusSpeedSegmentsHasFreeFlow,
  useBusSpeedSegmentsUrl,
} from '../../common/api/hooks/busSpeedSegments';
import { BusSpeedDataUnavailableError } from '../../common/api/busSpeedSegments';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { ErrorNotice } from '../../common/components/notices/ErrorNotice';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { Skeleton } from '../../common/components/ui/skeleton';
import type { BusRoute } from '../../common/types/lines';
import { cn } from '../../common/utils/cn';
import { ALL_ROUTES } from './constants';
import { BusSpeedLegend } from './map/BusSpeedLegend';
import { BusSpeedMapViewLazy as BusSpeedMapView } from './map/BusSpeedMapViewLazy';
import { RetiredRouteNotice, serviceEndBefore } from './RetiredRouteNotice';
import type { DayType, DirectionFilter, Period, TimeBand } from './types';
import { useColorBy, useSpeedMeasureChoice } from './useBusSpeedParams';

interface BusSpeedMapPanelProps {
  busRoute: BusRoute | undefined;
  /** One route of a combined route like SL4/SL5, or ALL_ROUTES. */
  routeId: string;
  date: string;
  period: Period;
  dayType: DayType;
  timeBand: TimeBand;
  direction: DirectionFilter;
  /** In an embed the map fills its frame, and the legend leaves out the speed and delay toggles. */
  embed?: boolean;
}

interface MapArchive {
  date: string | undefined;
  period: Period;
  timeBand: TimeBand;
}

/**
 * What the map colors segments by. Delay needs free-flow times, which archives from before
 * mbta-performance#166 don't have. For those the toggle is hidden and the map stays on speed,
 * keeping the choice for the next date that has them.
 */
export const useShownColorBy = ({ date, period, timeBand }: MapArchive) => {
  const { data: pmtilesUrl } = useBusSpeedSegmentsUrl(
    { date: date ?? '', period, timeBand },
    Boolean(date)
  );
  const colorBy = useColorBy();
  const { data: hasFreeFlow } = useBusSpeedSegmentsHasFreeFlow(pmtilesUrl);
  return { colorBy, hasFreeFlow, shown: hasFreeFlow ? colorBy.value : ('speed' as const) };
};

/** Whether the panel draws a map, rather than why there isn't one. Only then is there one to embed. */
export const useHasMap = ({
  busRoute,
  date,
  period,
  timeBand,
}: MapArchive & { busRoute: BusRoute | undefined; date: string }) => {
  const segments = useBusSpeedSegmentsUrl({ date, period, timeBand });
  return !serviceEndBefore(busRoute, date, period) && !segments.isError && Boolean(segments.data);
};

/** The speed map and its legend, or why there's no map for these dates. */
export const BusSpeedMapPanel = ({
  busRoute,
  routeId,
  date,
  period,
  dayType,
  timeBand,
  direction,
  embed = false,
}: BusSpeedMapPanelProps) => {
  const segments = useBusSpeedSegmentsUrl({ date, period, timeBand });
  const { data: pmtilesUrl } = segments;
  // Null for an archive from before dwell had a layer of its own. Read as running speeds until
  // that's known, as every archive from here on is.
  const { data: dwellsUrl } = useBusDwellsUrl({ date, period, timeBand });
  const { colorBy, hasFreeFlow, shown: shownColorBy } = useShownColorBy({ date, period, timeBand });
  const { measure, choice: speedChoice, onArchiveFields } = useSpeedMeasureChoice(pmtilesUrl);
  // Delay is running time against light traffic, so while it's shown the map and its popups read
  // running speed, and the choice of speed is put away until the map is back on speed.
  const shownMeasure = shownColorBy === 'delay' && measure ? 'running' : measure;

  const mapBox = cn(
    'w-full overflow-hidden rounded-sm',
    embed ? 'min-h-0 flex-1' : 'h-[28rem] md:h-[36rem]'
  );

  const serviceEnd = serviceEndBefore(busRoute, date, period);
  if (serviceEnd) return <RetiredRouteNotice serviceEnd={serviceEnd} period={period} />;
  if (segments.isLoading) return <Skeleton className={mapBox} />;
  // A date with no published file isn't a failure, it's just outside coverage.
  if (segments.error instanceof BusSpeedDataUnavailableError) return <NoDataNotice isLineMetric />;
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
            cooperativeGestures={embed}
          />
        </ErrorBoundary>
      </div>
      {/* Only with a map to read it against, not under "No data available". */}
      <BusSpeedLegend
        hasDwells={typeof dwellsUrl === 'string'}
        measure={shownMeasure}
        speedChoice={embed || shownColorBy === 'delay' ? undefined : speedChoice}
        colorBy={shownColorBy}
        colorByChoice={!embed && hasFreeFlow ? colorBy : undefined}
      />
    </>
  );
};
