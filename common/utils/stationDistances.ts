import type { Distance } from '../types/dataPoints';
import type { LineShort } from '../types/lines';
import { station_distances } from '../constants/station_distances';

const stationDistanceIndex: Partial<Record<LineShort, Record<string, Distance>>> =
  station_distances;

/**
 * Miles along the track from one station to another on `line`, travelling from `fromStationId`
 * toward `toStationId`. The two directions' platforms can be apart (across an intersection on the
 * Green Line's surface branches), so the order of the stations matters. Undefined for stations
 * with no stored distance, such as bus stops, and for pairs no train runs between in that order.
 */
export const getStationDistance = (
  line: LineShort,
  fromStationId: string,
  toStationId: string
): number | undefined => stationDistanceIndex[line]?.[fromStationId]?.[toStationId];
