import { DAY_TYPES, TIME_BANDS } from '../constants';
import { useDayType, useRankings, useShownPeriod, useTimeBand } from '../useBusSpeedParams';

/** The list's heading, and the filters behind it in words, for the page's card and its embed. */
export const useRankingsHeading = () => {
  const { metric, viewMode } = useRankings();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();

  const bandLabel = TIME_BANDS.find((band) => band.key === timeBand);
  const dayTypeLabel =
    viewMode === 'segment' && period !== 'daily'
      ? DAY_TYPES.find((dt) => dt.key === dayType)
      : undefined;
  const subtitle = [
    viewMode === 'route' ? metric.rankedBy : undefined,
    metric.frequentOnly ? 'Frequent bus routes only' : undefined,
    dayTypeLabel?.label,
    viewMode === 'segment' && bandLabel ? `${bandLabel.label} · ${bandLabel.hours}` : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return { title: viewMode === 'route' ? metric.title : 'Slowest segments', subtitle };
};
