import { getBusRouteDisplayName } from '../../../common/constants/lines';
import { TERMINAL_SECTION_NOTES } from '../constants';
import type { BusSpeedSegmentProperties, Period } from '../types';
import {
  compareRouteNames,
  formatSegmentDelay,
  formatSegmentSpeed,
  isPooledSegment,
  noSpeedReason,
  periodSuffix,
  segmentDistanceAndTime,
  segmentDwell,
  segmentSpeed,
  segmentSpeedColor,
  segmentSpeedRange,
} from '../utils';
import { PopupSection, RouteChip, RouteChips, Stat, StatList } from './PopupParts';

interface SegmentPopupContentProps {
  /**
   * Every feature on the hovered segment, all sharing its direction and stop pair: one per route,
   * more than one wherever routes run the same street, like SL4 and SL5 on Washington St. Led by
   * the pooled feature for the pair, where it's the one drawn (see shared_routes).
   */
  segments: BusSpeedSegmentProperties[];
  period: Period;
}

/** The segment's colour on the map, so the popup can be matched to the line under the cursor. */
const SpeedSwatch = ({ segment }: { segment: BusSpeedSegmentProperties }) => (
  <span
    aria-hidden
    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/25"
    style={{ backgroundColor: segmentSpeedColor(segment) }}
  />
);

const SegmentStats = ({
  segment,
  label,
  trips,
  period,
}: {
  segment: BusSpeedSegmentProperties;
  label?: string;
  trips: string;
  period: Period;
}) => {
  const speed = segmentSpeed(segment);
  const distanceAndTime = segmentDistanceAndTime(segment);
  // Only in archives from before dwell had a layer of its own, whose speeds count it.
  const dwell = segmentDwell(segment);
  const speedRange = segmentSpeedRange(segment);
  const delay = formatSegmentDelay(segment);
  return (
    <div>
      {label && <p className="font-semibold text-stone-600">{label}</p>}
      <p className="flex items-center gap-1.5">
        <SpeedSwatch segment={segment} />
        <span className="text-base leading-tight font-semibold tabular-nums">
          {formatSegmentSpeed(segment)}
        </span>
        {speed != null && (
          <span className="text-stone-500">
            median{segment.p50_running_speed_mph == null ? ', incl. time at stops' : ''}
          </span>
        )}
      </p>
      {speed == null && <p className="mt-0.5 text-stone-600">{noSpeedReason(segment)}</p>}
      <StatList>
        {delay && <Stat label="Delay">{delay}</Stat>}
        {speedRange && <Stat label="8 in 10 trips">{speedRange}</Stat>}
        {distanceAndTime && <Stat label="Distance">{distanceAndTime}</Stat>}
        {dwell && (
          <Stat label="Includes">
            About {dwell} at {segment.from_stop_name}
          </Stat>
        )}
        <Stat label="Trips">
          {trips}
          {periodSuffix(period)}
          {segment.n_interpolated > 0 && (
            <span className="text-stone-500">
              {' '}
              ({segment.n_interpolated} with an interpolated stop time)
            </span>
          )}
        </Stat>
      </StatList>
      {segment.terminal_section && (
        <p className="mt-1.5 text-stone-500">{TERMINAL_SECTION_NOTES[segment.terminal_section]}</p>
      )}
    </div>
  );
};

export const SegmentPopupContent = ({ segments, period }: SegmentPopupContentProps) => {
  const [{ direction_id, from_stop_name, to_stop_name }] = segments;
  const pooled = segments.find(isPooledSegment);
  const routes = segments.filter((segment) => !isPooledSegment(segment));
  // Named from the pooled feature where there is one, so a route whose own line hasn't loaded
  // with it is still listed.
  const routeNames = (pooled ? pooled.route_id.split(',') : routes.map((route) => route.route_id))
    .map(getBusRouteDisplayName)
    .toSorted(compareRouteNames);
  return (
    <div className="text-xs text-stone-900">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <RouteChips names={routeNames} />
        <span className="text-stone-500">· {direction_id === 1 ? 'Inbound' : 'Outbound'}</span>
      </p>
      <p className="mt-1 text-sm leading-snug font-semibold">
        {from_stop_name} <span className="font-normal text-stone-400">→</span> {to_stop_name}
      </p>
      <PopupSection>
        {pooled ? (
          <>
            <SegmentStats
              segment={pooled}
              label="All routes combined"
              trips={`${pooled.n_traversals} on ${routeNames.length === 2 ? 'both' : `all ${routeNames.length}`} routes`}
              period={period}
            />
            <ul className="mt-2 flex flex-col gap-0.5 border-t border-stone-200 pt-2">
              {routes.map((route) => (
                <li key={route.route_id} className="flex items-center gap-1.5">
                  <RouteChip name={getBusRouteDisplayName(route.route_id)} />
                  <SpeedSwatch segment={route} />
                  <span className="font-semibold tabular-nums">{formatSegmentSpeed(route)}</span>
                  <span className="ml-auto text-stone-500 tabular-nums">
                    {route.n_traversals} trips
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            {routes.map((route) => (
              <SegmentStats
                key={route.route_id}
                segment={route}
                label={
                  routes.length > 1 ? `Route ${getBusRouteDisplayName(route.route_id)}` : undefined
                }
                trips={`${route.n_traversals}`}
                period={period}
              />
            ))}
          </div>
        )}
      </PopupSection>
    </div>
  );
};
