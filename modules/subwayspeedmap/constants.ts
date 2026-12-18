import type { Period, TimeBand } from '../busspeedmap/types';

/** Computed from a day's trips per request, so months are left to a precomputed file some day. */
export const SUBWAY_PERIODS: { key: Period; label: string }[] = [
  { key: 'daily', label: 'Day' },
  { key: 'weekly', label: 'Week' },
];

export const SUBWAY_DEFAULT_PERIOD: Period = 'weekly';

/** Every day has every band of subway data, unlike the bus archives. */
export const SUBWAY_DEFAULT_TIME_BAND: TimeBand = 'all_day';

/** A segment needs this many trips for its median to be drawn, as on the bus map. */
export const MIN_TRIPS = 3;

/**
 * Speed ramp in mph, slow to fast, in the bus map's colors. Trains between stations run well past
 * the bus ramp's 24 mph top (on Dec 14, 2026 the Orange Line ran 40-49 mph between Oak Grove
 * and Community College), so this one is spread wider.
 */
export const SUBWAY_SPEED_COLOR_STOPS: [number, string][] = [
  [8, '#a50026'],
  [16, '#f46d43'],
  [25, '#fee090'],
  [35, '#74add1'],
  [45, '#313695'],
];

export const SPEED_MAP_GEOMETRY_PATH = '/speedmap/rapid_transit_segments.geojson';

/** [west, south, east, north] of the whole subway, for the map's bounds and opening view. */
export const SUBWAY_BOUNDS: [number, number, number, number] = [-71.26, 42.2, -70.98, 42.42];
