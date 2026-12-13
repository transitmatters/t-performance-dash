import { getBusRouteDisplayName } from '../../../common/constants/lines';
import { STATION_LINES } from '../constants';
import type { BusStopProperties, Period, StationProperties, StopDwell } from '../types';
import { formatDwell, periodSuffix } from '../utils';
import { PopupSection, RouteChip, RouteChips } from './PopupParts';

const splitList = (value: string): string[] => (value ? value.split(',') : []);

/** "B, C, D, E" for the Green Line's branches, read off the station's route_ids. */
const greenBranches = (routes: string[]): string =>
  routes
    .filter((route) => route.startsWith('Green-'))
    .map((route) => route.slice('Green-'.length))
    .join(', ');

export const StationPopupContent = ({ station }: { station: StationProperties }) => {
  const routes = splitList(station.routes);
  return (
    <div className="text-xs text-stone-900">
      <p className="text-sm leading-snug font-semibold">{station.stop_name}</p>
      <ul className="mt-1.5 flex flex-col gap-0.5">
        {splitList(station.lines).map((line) => {
          const branches = line === 'Green' ? greenBranches(routes) : '';
          return (
            <li key={line} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: STATION_LINES[line]?.color ?? '#6b7280' }}
              />
              {STATION_LINES[line]?.label ?? line}
              {branches && <span className="text-stone-600">· {branches}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface BusStopPopupContentProps {
  busStop: BusStopProperties;
  /** One per route stopping here, in route order (see stopDwellsByRoute). */
  dwells?: StopDwell[];
  period: Period;
}

export const BusStopPopupContent = ({ busStop, dwells = [], period }: BusStopPopupContentProps) => {
  const routes = splitList(busStop.routes).map(getBusRouteDisplayName);
  return (
    <div className="text-xs text-stone-900">
      <p className="text-sm leading-snug font-semibold">{busStop.stop_name}</p>
      {/* The pole's GTFS stop_id is the number printed on the stop's own sign. */}
      <p className="text-stone-500 tabular-nums">Stop {busStop.stop_id}</p>
      <p className="mt-1.5">
        <RouteChips names={routes} />
      </p>
      {dwells.length > 0 && (
        <PopupSection>
          <p className="text-stone-500">Median time at this stop{periodSuffix(period)}</p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {dwells.map((dwell) => (
              <li key={dwell.route_id} className="flex items-baseline gap-1.5">
                <RouteChip name={getBusRouteDisplayName(dwell.route_id)} />
                <span className="font-semibold tabular-nums">
                  {formatDwell(dwell.median_dwell_seconds)}
                </span>
                {dwell.p90_dwell_seconds != null &&
                  dwell.p90_dwell_seconds > dwell.median_dwell_seconds && (
                    <span className="text-stone-500">
                      1 in 10 over {formatDwell(dwell.p90_dwell_seconds)}
                    </span>
                  )}
                <span className="ml-auto pl-2 text-stone-500 tabular-nums">
                  {dwell.n_trips} trips
                </span>
              </li>
            ))}
          </ul>
        </PopupSection>
      )}
    </div>
  );
};
