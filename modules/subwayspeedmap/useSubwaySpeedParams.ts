import { useOption } from '../../common/hooks/useChartToggle';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { DEFAULT_DIRECTION, DIRECTIONS } from '../busspeedmap/constants';
import type { DirectionFilter } from '../busspeedmap/types';
import { directionLabels } from './utils';

/** The bus map's `direction` param, named the line's way: Northbound rather than Inbound. */
export const useSubwayDirection = (line: RapidTransitLineShort) => {
  const labels = directionLabels(line);
  return useOption<DirectionFilter>(
    DEFAULT_DIRECTION,
    DIRECTIONS.map(({ key }) => [key, labels[key]]),
    'direction'
  );
};
