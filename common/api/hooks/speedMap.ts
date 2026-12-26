import { useQueries, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import type { SpeedMapDay } from '../../../modules/subwayspeedmap/types';
import { ONE_DAY, ONE_HOUR } from '../../constants/time';
import type { RapidTransitLineShort } from '../../types/stations';
import { fetchSpeedMapDay, fetchSpeedMapGeometry } from '../speedMap';
import { mergeFailedQueries } from '../utils/retryableQuery';
import type { RetryableQuery } from '../utils/retryableQuery';

export type SpeedMapDaysResult =
  | { status: 'pending' }
  | { status: 'error'; query: RetryableQuery }
  | { status: 'success'; days: SpeedMapDay[] };

// Defined once so React Query keeps returning the same result until a day's query changes.
const combineDays = (results: UseQueryResult<SpeedMapDay>[]): SpeedMapDaysResult => {
  const failed = mergeFailedQueries(results.filter((result) => result.isError));
  if (failed) return { status: 'error', query: failed };
  const days = results.flatMap((result) => (result.data ? [result.data] : []));
  return days.length === results.length ? { status: 'success', days } : { status: 'pending' };
};

/** Each day's trips on `line`, one request per day, so every day is cached on its own. */
export const useSpeedMapDays = (line: RapidTransitLineShort, dates: string[]) =>
  useQueries({
    queries: dates.map((date) => ({
      queryKey: ['speedMapDay', line, date] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchSpeedMapDay(line, date, signal),
      staleTime: ONE_HOUR,
    })),
    combine: combineDays,
  });

export const useSpeedMapGeometry = () =>
  useQuery({
    queryKey: ['speedMapGeometry'],
    queryFn: fetchSpeedMapGeometry,
    staleTime: ONE_DAY,
  });
