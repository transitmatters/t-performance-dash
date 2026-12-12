import dayjs from 'dayjs';

import { useSearch } from '@tanstack/react-router';
import { EmbedFrame } from '../../common/components/embed/EmbedFrame';
import { PRETTY_DATE_FORMAT } from '../../common/constants/dates';
import type { ReliabilityEmbedChart } from '../../common/constants/staticRoutes';
import { useReliabilityDirection } from '../../common/hooks/usePageFilters';
import { useLinePage } from '../../common/hooks/usePageParams';
import { SUBWAY_LINES } from '../../common/types/lines';
import { canonicalDateRange } from '../../common/utils/dateParams';
import { getReliabilityEmbedTitle, getReliabilityPageUrl } from './embed';
import { ReliabilityEmbedBody } from './ReliabilityEmbedBody';

/** One Reliability page chart on its own, for iframing into articles. */
export const ReliabilityChartEmbed = ({ chart }: { chart: ReliabilityEmbedChart }) => {
  const { line, tab, linePath } = useLinePage();
  const isBus = line === 'line-bus';
  const isRide = line === 'line-RIDE';
  const isSubway = SUBWAY_LINES.includes(line);
  const query = useSearch({ from: '/embed/$line/reliability/$chart' });
  // Fills in missing or out-of-range dates without rewriting the URL, as the slow zone embed does.
  const { startDate, endDate } = canonicalDateRange({
    section: 'line',
    tab,
    page: 'reliability',
    search: query,
  });
  const direction = useReliabilityDirection();

  const detail = {
    'on-time':
      line === 'line-commuter-rail'
        ? 'Trains reaching their last stop within 5 min of schedule'
        : isRide
          ? 'Completed trips that picked up on time'
          : 'Headways within 25% of the scheduled gap',
    bunching: 'Headways half the scheduled gap or less, or half again as long or more',
    dropped: isBus
      ? 'Scheduled trips with no bus recorded (estimated)'
      : 'Out of every train scheduled',
    trips: 'Completed and requested trips per day',
    missed: 'Reported by the MBTA from September 2025',
    'excess-riders': 'Riders whose trip took at most 5 or 20 min longer than the MBTA’s baseline',
    'excess-peak': 'Riders within 5 min of the MBTA’s baseline, by time of day',
    'excess-time': 'Minutes over the MBTA’s baseline, per rider',
  }[chart];
  // Subway counts are split by direction; the page writes the param only for one direction
  const directionLabel =
    isSubway && direction.value !== 'both'
      ? direction.options.find(([key]) => key === direction.value)?.[1]
      : undefined;
  const when = `${dayjs(startDate).format(PRETTY_DATE_FORMAT)} – ${dayjs(endDate).format(PRETTY_DATE_FORMAT)}`;

  return (
    <EmbedFrame
      title={getReliabilityEmbedTitle(chart, { line, query })}
      subtitle={[detail, directionLabel, when].filter(Boolean).join(' · ')}
      href={getReliabilityPageUrl(chart, { linePath, query: { ...query, startDate, endDate } })}
    >
      <ReliabilityEmbedBody chart={chart} startDate={startDate} endDate={endDate} />
    </EmbedFrame>
  );
};
