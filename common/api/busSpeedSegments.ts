import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import {
  BUS_SPEED_SEGMENTS_BASE_PATH,
  BUS_SPEED_STOPS_PATH,
  PMTILES_SOURCE_LAYER,
} from '../../modules/busspeedmap/constants';
import { TWO_DAYS_AGO_STRING, YESTERDAY_STRING } from '../constants/dates';
import type {
  BusRouteDelaysResponse,
  BusSpeedSegmentLeaderboardResponse,
  FetchBusSpeedSegmentsOptions,
  FetchBusSpeedSegmentsUrlOptions,
  Period,
  TimeBand,
} from '../../modules/busspeedmap/types';
import { readJson } from './utils/fetch';

dayjs.extend(isoWeek);

/**
 * Thrown when a service date simply has no file — before coverage starts, during the
 * 2025-11-01..2025-12-23 gap, or before the day's ingest has run. Distinguished from a
 * genuine failure so the page can show "no data" rather than an error.
 */
export class BusSpeedDataUnavailableError extends Error {
  constructor(date: string) {
    super(`No bus speed segments published for ${date}.`);
    this.name = 'BusSpeedDataUnavailableError';
  }
}

/**
 * Year/month/day/week numbers are not zero-padded, matching the Events-lamp/ and Events/ key
 * layouts the rest of the performance bucket already uses.
 *
 * Weekly files are keyed by ISO week (Monday-start, and the year that ISO week belongs to --
 * not necessarily `date`'s calendar year for the last/first few days of December). Workday
 * vs. weekend vs. holiday is not part of the path: it's a property/key within each period's
 * files (a pmtiles feature property, or a leaderboard.json top-level key), selected
 * client-side rather than fetched separately.
 */
// oxlint-disable-next-line typescript/consistent-return -- exhaustive switch; tsc rejects a missed case
const periodDirectory = (date: string, period: Period): string => {
  const day = dayjs(date);
  switch (period) {
    case 'daily':
      return `daily/Year=${day.year()}/Month=${day.month() + 1}/Day=${day.date()}`;
    case 'weekly':
      return `weekly/Year=${day.isoWeekYear()}/Week=${day.isoWeek()}`;
    case 'monthly':
      return `monthly/Year=${day.year()}/Month=${day.month() + 1}`;
  }
};

/**
 * The six time bands share segments.pmtiles; all_day sits beside it in an archive of its own,
 * with the same layer and properties. In one archive, tippecanoe's drop-densest thinned every
 * all_day feature (identical geometry to a band feature) out of zooms 4-11, and the map opens
 * at 11.
 */
export const busSpeedSegmentsFile = (timeBand: TimeBand): string =>
  timeBand === 'all_day' ? 'segments_all_day.pmtiles' : 'segments.pmtiles';

export const busSpeedSegmentsPath = (date: string, period: Period, timeBand: TimeBand): string =>
  `${BUS_SPEED_SEGMENTS_BASE_PATH}/${periodDirectory(date, period)}/${busSpeedSegmentsFile(timeBand)}`;

/** The dwell points sit beside each segments archive, split by band and all_day the same way. */
export const busDwellsFile = (timeBand: TimeBand): string =>
  timeBand === 'all_day' ? 'dwells_all_day.pmtiles' : 'dwells.pmtiles';

export const busDwellsPath = (date: string, period: Period, timeBand: TimeBand): string =>
  `${BUS_SPEED_SEGMENTS_BASE_PATH}/${periodDirectory(date, period)}/${busDwellsFile(timeBand)}`;

export const busSpeedSegmentLeaderboardPath = (date: string, period: Period): string =>
  `${BUS_SPEED_SEGMENTS_BASE_PATH}/${periodDirectory(date, period)}/leaderboard.json`;

export const busRouteDelaysPath = (date: string, period: Period): string =>
  `${BUS_SPEED_SEGMENTS_BASE_PATH}/${periodDirectory(date, period)}/route_delays.json`;

/**
 * PMTiles are read byte-range by byte-range straight from the browser as the map pans and
 * zooms, so there is no whole-file fetch or parse to do up front. This just confirms the
 * file exists for the date, so a service date outside coverage still surfaces as "no data"
 * instead of the pmtiles reader failing on a 404 deep inside maplibre.
 */
export const fetchBusSpeedSegmentsUrl = async ({
  date,
  period,
  timeBand,
}: FetchBusSpeedSegmentsUrlOptions): Promise<string> => {
  if (!date) throw new Error('A service date is required to load bus speed segments.');

  const url = new URL(busSpeedSegmentsPath(date, period, timeBand), window.location.origin);
  const response = await fetch(url.toString(), { method: 'HEAD' });

  // A missing object is served as the site's own HTML 404 page, so the status has to be
  // checked before this URL goes anywhere near the pmtiles reader.
  if (response.status === 403 || response.status === 404) {
    throw new BusSpeedDataUnavailableError(date);
  }
  if (!response.ok) {
    throw new Error(`Failed to load bus speed segments for ${date}.`);
  }

  return url.toString();
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Whether a segments archive carries free-flow running times (mbta-performance#166), which the
 * map's delay colouring needs. Archives published before the pipeline wrote them don't, and
 * neither do any rebuilt from them. Read off the property list tippecanoe writes into the
 * archive's metadata, a range request or two rather than a tile, since a feature can be missing
 * the property just for want of quiet-hour trips.
 *
 * pmtiles is loaded here on demand, so the page doesn't take it on before the map needs it.
 */
export const fetchBusSpeedSegmentsHasFreeFlow = async (url: string): Promise<boolean> => {
  const { PMTiles } = await import('pmtiles');
  // Each layer's properties, in the `vector_layers` tippecanoe writes into the metadata.
  const metadata = await new PMTiles(url).getMetadata();
  const layers: unknown = isRecord(metadata) ? metadata.vector_layers : undefined;
  if (!Array.isArray(layers)) return false;
  return layers.some(
    (layer: unknown) =>
      isRecord(layer) &&
      layer.id === PMTILES_SOURCE_LAYER &&
      isRecord(layer.fields) &&
      'free_flow_running_time_seconds' in layer.fields
  );
};

/**
 * The newest day with published segments: yesterday once its ingest has run, otherwise the day
 * before. Cached for the page load by `latestBusSpeedDateQuery`.
 */
export const fetchLatestBusSpeedDate = (): Promise<string> =>
  fetch(
    new URL(
      busSpeedSegmentsPath(YESTERDAY_STRING, 'daily', 'all_day'),
      window.location.origin
    ).toString(),
    { method: 'HEAD' }
  )
    .then((response) => (response.ok ? YESTERDAY_STRING : TWO_DAYS_AGO_STRING))
    .catch(() => TWO_DAYS_AGO_STRING);

/**
 * Like fetchBusSpeedSegmentsUrl, for the dwell points beside the segments. Resolves to null
 * rather than throwing when there's no file: archives published before the pipeline split dwell
 * out of the segments have none, and their segments still carry it (see ArrivalToArrivalSpeeds).
 */
export const fetchBusDwellsUrl = async ({
  date,
  period,
  timeBand,
}: FetchBusSpeedSegmentsUrlOptions): Promise<string | null> => {
  if (!date) throw new Error('A service date is required to load bus dwells.');

  const url = new URL(busDwellsPath(date, period, timeBand), window.location.origin);
  const response = await fetch(url.toString(), { method: 'HEAD' });

  if (response.status === 403 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to load bus dwells for ${date}.`);

  return url.toString();
};

/**
 * Unlike the pmtiles archive, the leaderboard file is meant to be fetched and parsed whole -- a
 * plain GET + response.json(), not a byte-range read. Its 500 rows per slice come to ~1.7MB of
 * JSON for a month, so the pipeline stores it with `Content-Encoding: gzip` (~180KB on the
 * wire; CloudFront doesn't compress this path). The browser inflates that itself, so there's
 * nothing to unwrap here.
 */
export const fetchBusSpeedSegmentLeaderboard = async ({
  date,
  period,
}: FetchBusSpeedSegmentsOptions): Promise<BusSpeedSegmentLeaderboardResponse> => {
  if (!date)
    throw new Error('A service date is required to load the bus speed segment leaderboard.');

  const url = new URL(busSpeedSegmentLeaderboardPath(date, period), window.location.origin);
  const response = await fetch(url.toString());

  if (response.status === 403 || response.status === 404) {
    throw new BusSpeedDataUnavailableError(date);
  }
  if (!response.ok) {
    throw new Error(`Failed to load the bus speed segment leaderboard for ${date}.`);
  }

  return readJson(response);
};

/**
 * Each route direction's median trip against free flow, beside the leaderboard and fetched whole
 * like it (gzipped by the pipeline: about 21KB for a week, 27KB for a month). Resolves to null
 * when there's no file, as for every archive published before the pipeline wrote one: the speed
 * map then just leaves out what it would show.
 */
export const fetchBusRouteDelays = async ({
  date,
  period,
}: FetchBusSpeedSegmentsOptions): Promise<BusRouteDelaysResponse | null> => {
  if (!date) throw new Error('A service date is required to load bus route delays.');

  const url = new URL(busRouteDelaysPath(date, period), window.location.origin);
  const response = await fetch(url.toString());

  if (response.status === 403 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to load bus route delays for ${date}.`);

  return readJson(response);
};

/** Every PMTiles v3 archive opens with these seven ASCII bytes. */
const PMTILES_MAGIC = 'PMTiles';

/**
 * Unlike the per-period segment tiles, the stops reference archive is small (~100KB) and
 * fixed, so it's fetched whole, once, and served to maplibre from memory for the rest of the
 * session rather than read range by range.
 *
 * Resolves to undefined when the file isn't there (not yet uploaded, or served as the site's
 * own HTML 404 page) -- the stops are context only, so the map just draws without them.
 */
export const fetchBusSpeedStops = async (): Promise<ArrayBuffer | undefined> => {
  const url = new URL(BUS_SPEED_STOPS_PATH, window.location.origin);
  const response = await fetch(url.toString());

  if (response.status === 403 || response.status === 404) return undefined;
  if (!response.ok) throw new Error('Failed to load bus speed map stops.');

  const buffer = await response.arrayBuffer();
  const magic = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(7, buffer.byteLength)));
  return magic === PMTILES_MAGIC ? buffer : undefined;
};
