import type { Direction } from '../../../common/types/dataPoints';
import type { Line } from '../../../common/types/lines';
import { objectEntries } from '../../../common/utils/objects';
import type { SlowZonesLineName } from '../types';

export const DirectionObject: { [key in Direction]: string } = {
  northbound: 'Northbound',
  southbound: 'Southbound',
};

export const DIRECTION_OPTIONS: [Direction, string][] = objectEntries(DirectionObject);

export const SLOW_ZONES_LINE_KEYS: Record<SlowZonesLineName, Line> = {
  Red: 'line-red',
  Orange: 'line-orange',
  Blue: 'line-blue',
  Green: 'line-green',
  Mattapan: 'line-mattapan',
};

export const SLOW_ZONES_LINE_OPTIONS: [SlowZonesLineName, string][] = [
  ['Red', 'Red'],
  ['Orange', 'Orange'],
  ['Blue', 'Blue'],
  ['Green', 'Green'],
  ['Mattapan', 'Mattapan'],
];
