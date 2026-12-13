import { useSearch } from '@tanstack/react-router';
import { EmbedFrame } from '../../../common/components/embed/EmbedFrame';
import { ChartPlaceHolder } from '../../../common/components/graphics/ChartPlaceHolder';
import { getRankingsPageUrl, parseRankingsEmbedRows } from '../embed';
import {
  useDayType,
  useFrequentRoutesOnly,
  useRankings,
  useSegmentRoute,
  useShownPeriod,
  useTimeBand,
} from '../useBusSpeedParams';
import { InProgressBadge } from '../InProgressBadge';
import { useEmbedDate } from '../useEmbedDate';
import { periodLabel } from '../utils';
import { BusSpeedRouteLeaderboardSection } from './BusSpeedRouteLeaderboardSection';
import { BusSpeedSegmentLeaderboardSection } from './BusSpeedSegmentLeaderboardSection';
import { useRankingsHeading } from './useRankingsHeading';

/** The top of a Rankings list, for iframing into articles. `?top=` sets how many rows. */
export const RankingsEmbed = () => {
  const query = useSearch({ from: '/embed/$line/leaderboard' });
  const { date, latest } = useEmbedDate(query.date);
  const { metric, viewMode } = useRankings();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const { enabled: frequent } = useFrequentRoutesOnly();
  const { title, subtitle } = useRankingsHeading();
  const { value: segRoute } = useSegmentRoute();
  const limit = parseRankingsEmbedRows(query.top);
  const frequentRoutesOnly = frequent || Boolean(metric.frequentOnly);

  return (
    <EmbedFrame
      title={`MBTA bus rankings: ${title}`}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {[
            periodLabel(date, period),
            viewMode === 'segment' && segRoute && `Route ${segRoute}`,
            subtitle,
            frequent && !metric.frequentOnly && 'Frequent bus routes only',
          ]
            .filter(Boolean)
            .join(' · ')}
          <InProgressBadge date={date} period={period} />
        </span>
      }
      href={getRankingsPageUrl({ ...query, date })}
    >
      <div className="flex h-full flex-col gap-3 overflow-y-auto">
        {!date ? (
          <ChartPlaceHolder query={latest} />
        ) : viewMode === 'route' ? (
          <BusSpeedRouteLeaderboardSection
            date={date}
            period={period}
            metric={metric}
            frequentRoutesOnly={frequentRoutesOnly}
            limit={limit}
          />
        ) : (
          <BusSpeedSegmentLeaderboardSection
            date={date}
            period={period}
            dayType={dayType}
            timeBand={timeBand}
            frequentRoutesOnly={frequentRoutesOnly}
            limit={limit}
          />
        )}
      </div>
    </EmbedFrame>
  );
};
