import { getBusRouteDisplayName } from '../../../common/constants/lines';
import { TERMINAL_SECTION_NOTES } from '../constants';
import type {
  BusSpeedSegmentProperties,
  Period,
  SegmentColorBy,
  SpeedMeasure,
  StopDwell,
} from '../types';
import {
  compareRouteNames,
  formatDelayRatio,
  formatDelaySeconds,
  formatDwell,
  formatSegmentDelay,
  fromStopDwellSeconds,
  formatSegmentSpeed,
  isPooledSegment,
  noDelayReason,
  noSpeedReason,
  periodSuffix,
  segmentDelay,
  segmentDelayColor,
  segmentDistanceAndTime,
  segmentDwell,
  segmentFreeFlowTime,
  segmentSpeed,
  segmentSpeedColor,
  segmentSpeedMeasure,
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
  /** Which speed to show, where the archive carries both (see segmentSpeed). */
  measure?: SpeedMeasure;
  /** What the map colours segments by, which leads the popup (see SegmentStats). */
  colorBy?: SegmentColorBy;
  /** The first stop's dwell points, one per route, where the speed shown counts time there. */
  dwells?: StopDwell[];
}

interface SwatchProps {
  segment: BusSpeedSegmentProperties;
  measure?: SpeedMeasure;
  colorBy: SegmentColorBy;
}

/** The segment's colour on the map, so the popup can be matched to the line under the cursor. */
const Swatch = ({ segment, measure, colorBy }: SwatchProps) => (
  <span
    aria-hidden
    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/25"
    style={{
      backgroundColor:
        colorBy === 'delay' ? segmentDelayColor(segment) : segmentSpeedColor(segment, measure),
    }}
  />
);

/** The figure the map is coloured by, in bold beside its swatch, and what it is in grey. */
const Headline = ({ figure, note, ...swatch }: SwatchProps & { figure: string; note?: string }) => (
  <p className="flex items-center gap-1.5">
    <Swatch {...swatch} />
    {/* Kept on one line: the note wraps instead, where the two don't fit side by side. */}
    <span className="text-base leading-tight font-semibold whitespace-nowrap tabular-nums">
      {figure}
    </span>
    {note && <span className="text-stone-500">{note}</span>}
  </p>
);

/**
 * One segment's figures, led by whichever the map is coloured by, so the number in bold is the
 * one the colour under the cursor stands for: its median speed, or how much longer its median
 * trip took than the same stretch in light traffic. The other sits in the rows below.
 */
const SegmentStats = ({
  segment,
  label,
  trips,
  period,
  measure,
  colorBy,
  dwells,
}: {
  segment: BusSpeedSegmentProperties;
  label?: string;
  trips: string;
  period: Period;
  measure?: SpeedMeasure;
  colorBy: SegmentColorBy;
  dwells?: StopDwell[];
}) => {
  const speed = segmentSpeed(segment, measure);
  const isArrival = segmentSpeedMeasure(segment, measure) === 'arrival';
  const distanceAndTime = segmentDistanceAndTime(segment, measure);
  // The time at the first stop, which an arrival-to-arrival speed counts. On the segment itself in
  // archives from before dwell had a layer of its own, and since then off that layer.
  const fromStopDwell = isArrival ? fromStopDwellSeconds(segment, dwells) : undefined;
  const dwell = segmentDwell(segment) ?? (fromStopDwell ? formatDwell(fromStopDwell) : undefined);
  const speedRange = segmentSpeedRange(segment, measure);
  const isDelay = colorBy === 'delay';
  const delay = segmentDelay(segment);
  // Which speed it is. The Includes row below says how much, where the stop's dwell is known.
  const speedNote = `median${isArrival ? (dwell ? '' : ', incl. time at stops') : ', excl. time at stops'}`;
  const swatch = { segment, measure, colorBy };
  return (
    <div>
      {label && <p className="font-semibold text-stone-600">{label}</p>}
      {isDelay ? (
        <Headline
          {...swatch}
          figure={formatDelayRatio(segment)}
          note={delay ? 'as long as in light traffic' : undefined}
        />
      ) : (
        <Headline
          {...swatch}
          figure={formatSegmentSpeed(segment, measure)}
          note={speed != null ? speedNote : undefined}
        />
      )}
      {isDelay && !delay && <p className="mt-0.5 text-stone-600">{noDelayReason(segment)}</p>}
      {!isDelay && speed == null && (
        <p className="mt-0.5 text-stone-600">{noSpeedReason(segment, measure)}</p>
      )}
      <StatList>
        {isDelay ? (
          <>
            {formatDelaySeconds(segment) && (
              <Stat label="Slower by">{formatDelaySeconds(segment)}</Stat>
            )}
            {speed != null && (
              <Stat label="Speed">
                {formatSegmentSpeed(segment, measure)} {speedNote}
              </Stat>
            )}
          </>
        ) : (
          delay && <Stat label="Delay">{formatSegmentDelay(segment)}</Stat>
        )}
        {speedRange && <Stat label="8 in 10 trips">{speedRange}</Stat>}
        {distanceAndTime && <Stat label="Distance">{distanceAndTime}</Stat>}
        {isDelay && delay && <Stat label="Light traffic">{segmentFreeFlowTime(segment)}</Stat>}
        {dwell && (
          <Stat label="Includes">
            About {dwell} stopped at {segment.from_stop_name}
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

export const SegmentPopupContent = ({
  segments,
  period,
  measure,
  colorBy = 'speed',
  dwells,
}: SegmentPopupContentProps) => {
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
              measure={measure}
              colorBy={colorBy}
              dwells={dwells}
            />
            <ul className="mt-2 flex flex-col gap-0.5 border-t border-stone-200 pt-2">
              {routes.map((route) => (
                <li key={route.route_id} className="flex items-center gap-1.5">
                  <RouteChip name={getBusRouteDisplayName(route.route_id)} />
                  <Swatch segment={route} measure={measure} colorBy={colorBy} />
                  <span className="font-semibold tabular-nums">
                    {colorBy === 'delay'
                      ? formatDelayRatio(route)
                      : formatSegmentSpeed(route, measure)}
                  </span>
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
                measure={measure}
                colorBy={colorBy}
                dwells={dwells}
              />
            ))}
          </div>
        )}
      </PopupSection>
    </div>
  );
};
