import { useLatestBusSpeedDate } from '../../common/api/hooks/busSpeedSegments';
import { asDate } from '../../common/utils/dateParams';

/**
 * The date a speed map or Rankings embed shows: its own, or the newest published. Filled in without
 * rewriting the URL, as the slow zone embed does, so an embed with no date keeps showing the latest.
 */
export const useEmbedDate = (date: string | undefined) => {
  const latest = useLatestBusSpeedDate();
  return { date: asDate(date) ?? latest.data, latest };
};
