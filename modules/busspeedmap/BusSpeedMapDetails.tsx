'use client';

import { useSearch } from '@tanstack/react-router';
import { EmbedButton } from '../../common/components/buttons/EmbedButton';
import { ChartActions } from '../../common/components/charts/ChartActions';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { getBusRouteDataIds } from '../../common/constants/lines';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import { useLinePage, useSingleDate } from '../../common/hooks/usePageParams';
import { BusRouteDelayCard } from './BusRouteDelayCard';
import { BusSpeedDataNotes } from './BusSpeedDataNotes';
import { BusSpeedMapPanel, useHasMap, useShownColorBy } from './BusSpeedMapPanel';
import { ALL_ROUTES, TIME_BANDS } from './constants';
import { getBusSpeedMapEmbedSnippet } from './embed';
import { InProgressBadge } from './InProgressBadge';
import { serviceEndBefore } from './RetiredRouteNotice';
import {
  useDayType,
  useDirection,
  useDirectionAndDays,
  useRouteId,
  useShownPeriod,
  useSpeedMeasure,
  useTimeBand,
} from './useBusSpeedParams';

export function BusSpeedMapDetails() {
  const { busRoute } = useLinePage();
  const { date } = useSingleDate();
  const query = useSearch({ strict: false });
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const { value: direction } = useDirection();
  const { value: routeId } = useRouteId(busRoute ? getBusRouteDataIds(busRoute) : []);
  const { value: speed } = useSpeedMeasure();
  const { shown: colorBy } = useShownColorBy({ date, period, timeBand });
  const hasMap = useHasMap({ busRoute, date, period, timeBand });
  // Every filter on screen, defaults included, so an embed keeps showing what was copied. Its color
  // is the one the map shows, which is speed where the archive has no free-flow times.
  const shown = {
    ...query,
    date,
    period,
    dayType,
    band: timeBand,
    direction,
    speed,
    colorBy,
  };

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
          />
          <div className="flex flex-col gap-3">
            <BusSpeedMapPanel
              busRoute={busRoute}
              routeId={routeId}
              date={date}
              period={period}
              dayType={dayType}
              timeBand={timeBand}
              direction={direction}
            />
            <ChartActions
              datasetName="bus-speed-map"
              embed={
                hasMap && (
                  <EmbedButton getSnippet={() => getBusSpeedMapEmbedSnippet('map', shown)} />
                )
              }
            />
          </div>
        </WidgetDiv>
        {!serviceEndBefore(busRoute, date, period) && (
          <BusRouteDelayCard
            embedQuery={shown}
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
