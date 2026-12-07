import { useQueries } from '@tanstack/react-query';
import { ridershipQuery } from '../../common/api/hooks/ridership';
import { DATE_FORMAT, TODAY } from '../../common/constants/dates';
import { SYSTEM_RIDERSHIP_LINES, summarizeRidership } from './ridershipHero';
import type { RidershipSummary } from './ridershipHero';

export type RidershipHeroState = 'loading' | 'ready' | 'empty';

// Two years and a month back: a year of weeks to show, the year before to compare against, and
// room for the counts arriving a few weeks behind.
const START_DATE = TODAY.subtract(2, 'year').subtract(1, 'month').format(DATE_FORMAT);
const END_DATE = TODAY.format(DATE_FORMAT);

/**
 * Weekly riders on every subway line and bus route, summed. Every visitor asks for the same dates,
 * so the API's edge cache serves all but the first.
 */
export const useRidershipHero = (): { summary?: RidershipSummary; state: RidershipHeroState } => {
  const results = useQueries({
    queries: SYSTEM_RIDERSHIP_LINES.map((line_id) =>
      ridershipQuery({ line_id, start_date: START_DATE, end_date: END_DATE })
    ),
  });
  if (results.some((result) => result.isPending)) return { state: 'loading' };
  const summary = summarizeRidership(results.map((result) => result.data));
  return { summary, state: summary ? 'ready' : 'empty' };
};
