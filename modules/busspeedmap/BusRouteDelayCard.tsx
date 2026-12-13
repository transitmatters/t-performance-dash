'use client';

import { useBusRouteDelays, useLatestBusSpeedDate } from '../../common/api/hooks/busSpeedSegments';
import { EmbedButton } from '../../common/components/buttons/EmbedButton';
import { ChartActions } from '../../common/components/charts/ChartActions';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import { getBusRouteDisplayName } from '../../common/constants/lines';
import type { QueryParams } from '../../common/types/router';
import { FOCUS_RING_ON_SURFACE } from '../../common/styles/general';
import { cn } from '../../common/utils/cn';
import { DELAY_LOST_COLOR, DIRECTION_IDS, TIME_BANDS } from './constants';
import { getBusSpeedMapEmbedSnippet } from './embed';
import type { RouteDelayRow } from './routeDelays';
import { routeDelayCardContent, tripMinutes } from './routeDelays';
import type { DayType, DirectionFilter, Period } from './types';
import { useDirectionAndDays, useTimeBand } from './useBusSpeedParams';
import { inProgressThrough } from './utils';

interface BusRouteDelayCardProps {
  date: string;
  period: Period;
  dayType: DayType;
  direction: DirectionFilter;
  /** The route_ids on show: one, or each of a combined route like SL4/SL5. */
  routeIds: string[];
}

const FREE_FLOW_BAR = 'bg-stone-300 dark:bg-stone-600';

const DAY_TYPE_SERVICE: Record<DayType, string> = {
  business_day: 'weekday',
  weekend_or_holiday: 'weekend or holiday',
};

const Legend = () => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    <span className="flex items-center gap-1.5">
      <span className={cn('h-2.5 w-4 rounded-sm', FREE_FLOW_BAR)} />
      In light traffic
    </span>
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-4 rounded-sm" style={{ backgroundColor: DELAY_LOST_COLOR }} />
      Lost to delay
    </span>
  </div>
);

interface BandRowsProps {
  rows: RouteDelayRow[];
  /** The longest running time on the card, in minutes, which the bars are drawn against. */
  longest: number;
  /** Rows pick the map's time band. An embed has no map beside it, so its rows are plain. */
  interactive: boolean;
}

const ROW =
  'grid w-full grid-cols-[5.5rem_1fr_auto] items-center gap-x-3 rounded-md px-2 py-1.5 text-left text-sm sm:grid-cols-[7.5rem_1fr_auto]';

/** A bar per band: the median trip's time between stops, the part it lost to delay in colour. */
const BandRows = ({ rows, longest, interactive }: BandRowsProps) => {
  const timeBand = useTimeBand();

  return (
    <ol className="flex flex-col">
      {rows.map(({ band, entry }) => {
        const { label, hours } = TIME_BANDS.find(({ key }) => key === band) ?? {};
        const selected = interactive && band === timeBand.value;
        const minutes = entry && tripMinutes(entry);
        const content = (
          <>
            <span className="row-span-2 flex flex-col leading-tight">
              <span className={cn('text-foreground', selected && 'font-semibold')}>{label}</span>
              <span className="text-xs text-muted-foreground">{hours}</span>
            </span>
            {minutes ? (
              <>
                <span className="flex h-3 overflow-hidden rounded-sm" aria-hidden>
                  <span
                    className={FREE_FLOW_BAR}
                    style={{
                      width: `${(Math.min(minutes.freeFlow, minutes.running) / longest) * 100}%`,
                    }}
                  />
                  <span
                    style={{
                      width: `${(minutes.lost / longest) * 100}%`,
                      backgroundColor: DELAY_LOST_COLOR,
                    }}
                  />
                </span>
                <span className="text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
                  {minutes.lost} min lost
                </span>
                <span className="col-span-2 text-xs text-muted-foreground tabular-nums">
                  {minutes.running} min between stops, against {minutes.freeFlow} at free flow ·{' '}
                  {entry.n_trips.toLocaleString()} trips
                </span>
              </>
            ) : (
              <span className="col-span-2 row-span-2 text-xs text-muted-foreground">
                Too few trips with a light-traffic time
              </span>
            )}
          </>
        );
        return (
          <li key={band}>
            {interactive ? (
              // Picks the band for the map too, so the slow stretches behind a long bar are a
              // click away.
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => timeBand.setValue(band)}
                className={cn(ROW, 'hover:bg-muted', selected && 'bg-muted', FOCUS_RING_ON_SURFACE)}
              >
                {content}
              </button>
            ) : (
              <div className={ROW}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
};

interface BusRouteDelayBodyProps extends BusRouteDelayCardProps {
  /** False in an embed, where there's no map for a row to pick the time band of. */
  interactive?: boolean;
}

/** The card's bars, legend and note, without its frame, so an embed can frame them its own way. */
export const BusRouteDelayBody = ({
  date,
  period,
  dayType,
  direction,
  routeIds,
  interactive = true,
}: BusRouteDelayBodyProps) => {
  const delays = useBusRouteDelays({ date, period }, Boolean(date));
  const { data: latestDate } = useLatestBusSpeedDate();

  const renderBody = () => {
    if (delays.data === null) {
      return (
        <p className="text-sm text-muted-foreground">
          No light-traffic times were published for these dates.
        </p>
      );
    }
    if (delays.isError || !delays.data) return <ChartPlaceHolder query={delays} />;

    const content = routeDelayCardContent(
      delays.data,
      period,
      dayType,
      routeIds,
      DIRECTION_IDS[direction]
    );
    if (content.kind === 'noDays') {
      const unit = period === 'monthly' ? 'month' : 'week';
      const service = DAY_TYPE_SERVICE[dayType];
      return (
        <p className="text-sm text-muted-foreground">
          {inProgressThrough(date, period, latestDate)
            ? `No ${service} service has run yet this ${unit}.`
            : `No ${service} service this ${unit}.`}
        </p>
      );
    }
    if (content.kind === 'tooFew') {
      return (
        <p className="text-sm text-muted-foreground">
          Not enough trips with a light-traffic time for these days and this direction. A route
          needs trips before 6 AM or after 10 PM to measure it.
        </p>
      );
    }

    return (
      <>
        <Legend />
        {content.routes.map(({ routeId, rows }) => (
          <section key={routeId} className="flex flex-col gap-1">
            {content.showRouteNames ? (
              <h3 className="text-base font-medium text-foreground">
                Route {getBusRouteDisplayName(routeId)}
              </h3>
            ) : null}
            <BandRows rows={rows} longest={content.longest} interactive={interactive} />
          </section>
        ))}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {renderBody()}
      <p className="text-xs text-muted-foreground">
        Each bar is the median trip’s time moving between stops, for trips setting out at that time
        of day. The grey part is the same trip in light traffic: how long it takes before 6 AM and
        after 10 PM, when traffic is light. Delay counts whatever holds a bus up between stops,
        traffic and signals alike, but not time at stops. A trip counts when at least 90% of its
        route has a light-traffic time.{interactive && ' Pick a time of day to show it on the map.'}
      </p>
    </div>
  );
};

/**
 * How many minutes the median trip loses to delay between stops, in each time band, for the route
 * and direction on the speed map. Shows nothing for an archive published before the pipeline wrote
 * route delays.
 */
export const BusRouteDelayCard = ({
  embedQuery,
  ...props
}: BusRouteDelayCardProps & {
  /** The speed map's filters, for the card's embed code. */
  embedQuery: QueryParams;
}) => {
  const { date, period, dayType, direction, routeIds } = props;
  const delays = useBusRouteDelays({ date, period }, Boolean(date));
  const directionAndDays = useDirectionAndDays();

  if (delays.isLoading || delays.data === null) return null;

  // Only bars are worth embedding, not why there aren't any.
  const hasBars =
    delays.data !== undefined &&
    routeDelayCardContent(delays.data, period, dayType, routeIds, DIRECTION_IDS[direction]).kind ===
      'routes';

  return (
    <WidgetDiv>
      <WidgetTitle
        title="Delay vs light-traffic time"
        subtitle={`Minutes lost per trip · ${directionAndDays}`}
      />
      <BusRouteDelayBody {...props} />
      <ChartActions
        datasetName="bus-route-delay"
        className="mt-2"
        embed={
          hasBars && (
            <EmbedButton getSnippet={() => getBusSpeedMapEmbedSnippet('delay', embedQuery)} />
          )
        }
      />
    </WidgetDiv>
  );
};
