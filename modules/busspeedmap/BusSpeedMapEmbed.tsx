import { useSearch } from '@tanstack/react-router';
import { EmbedFrame } from '../../common/components/embed/EmbedFrame';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { getBusRouteDataIds } from '../../common/constants/lines';
import type { BusSpeedMapEmbedChart } from '../../common/constants/staticRoutes';
import { useLinePage } from '../../common/hooks/usePageParams';
import { BusRouteDelayBody } from './BusRouteDelayCard';
import { BusSpeedMapPanel } from './BusSpeedMapPanel';
import { ALL_ROUTES, TIME_BANDS } from './constants';
import { getBusSpeedMapEmbedTitle, getBusSpeedMapPageUrl } from './embed';
import {
  useDayType,
  useDirection,
  useRouteId,
  useShownPeriod,
  useTimeBand,
} from './useBusSpeedParams';
import { InProgressBadge } from './InProgressBadge';
import { useEmbedDate } from './useEmbedDate';
import { directionAndDaysLabel, periodLabel } from './utils';

/** The bus speed map, or its delay against light traffic, on its own for iframing into articles. */
export const BusSpeedMapEmbed = ({ chart }: { chart: BusSpeedMapEmbedChart }) => {
  const { busRoute } = useLinePage();
  const query = useSearch({ from: '/embed/$line/speedmap/$chart' });
  const { date, latest } = useEmbedDate(query.date);
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const { value: direction } = useDirection();
  const { value: routeId } = useRouteId(busRoute ? getBusRouteDataIds(busRoute) : []);
  const routeIds =
    routeId === ALL_ROUTES ? (busRoute ? getBusRouteDataIds(busRoute) : []) : [routeId];

  const band = TIME_BANDS.find(({ key }) => key === timeBand);
  const subtitle = [
    chart === 'delay' && 'Minutes lost per trip',
    periodLabel(date, period),
    directionAndDaysLabel(date, period, dayType, direction),
    chart === 'map' &&
      band &&
      (band.key === 'all_day' ? band.label : `${band.label}, ${band.hours}`),
  ]
    .filter(Boolean)
    .join(' · ');

  const renderBody = () => {
    if (!date) return <ChartPlaceHolder query={latest} />;
    if (chart === 'delay') {
      return (
        <div className="h-full overflow-y-auto">
          <BusRouteDelayBody
            date={date}
            period={period}
            dayType={dayType}
            direction={direction}
            routeIds={routeIds}
            interactive={false}
          />
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col gap-2">
        <BusSpeedMapPanel
          busRoute={busRoute}
          routeId={routeId}
          date={date}
          period={period}
          dayType={dayType}
          timeBand={timeBand}
          direction={direction}
          embed
        />
      </div>
    );
  };

  return (
    <EmbedFrame
      title={getBusSpeedMapEmbedTitle(chart, query)}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {subtitle}
          <InProgressBadge date={date} period={period} />
        </span>
      }
      href={getBusSpeedMapPageUrl(chart, { ...query, date })}
    >
      {renderBody()}
    </EmbedFrame>
  );
};
