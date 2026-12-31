import { SPEED_MAP_GEOMETRY_PATH } from '../../modules/subwayspeedmap/constants';
import type { SpeedMapDay, SpeedMapGeometry } from '../../modules/subwayspeedmap/types';
import type { RapidTransitLineShort } from '../types/stations';
import { fetchOrThrow } from './utils/ApiError';
import { apiFetch, readJson } from './utils/fetch';

export const fetchSpeedMapDay = (
  line: RapidTransitLineShort,
  date: string,
  signal?: AbortSignal
): Promise<SpeedMapDay> =>
  apiFetch({
    path: '/api/speedmap/{user_date}',
    pathParams: { user_date: date },
    options: { line },
    errorMessage: `Failed to fetch ${line} Line speeds for ${date}`,
    signal,
  });

/** Every line's track and stations, a static file served beside the app. */
export const fetchSpeedMapGeometry = async (): Promise<SpeedMapGeometry> => {
  const url = new URL(SPEED_MAP_GEOMETRY_PATH, window.location.origin);
  const response = await fetchOrThrow(url.toString(), undefined, 'Failed to fetch subway track');
  return readJson(response);
};
