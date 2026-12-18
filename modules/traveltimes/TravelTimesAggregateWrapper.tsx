import { useMemo } from 'react';
import type { ChunkedAggregateQueryResult, DayFilter } from '../../common/types/charts';
import type { Station } from '../../common/types/stations';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { ChartStack } from '../../common/components/charts/ChartStack';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { PartialDataNotice } from '../../common/components/notices/PartialDataNotice';
import { StatStrip } from '../../common/components/widgets/StatStrip';
import {
  filterByDayType,
  getAggDataWidgets,
  getComparisonData,
  getTripSummaryWidgets,
} from '../../common/utils/widgets';
import { useDateRange } from '../../common/hooks/usePageParams';
import { TravelTimesAggregateChart } from './charts/TravelTimesAggregateChart';

interface TravelTimesAggregateWrapperProps {
  query: ChunkedAggregateQueryResult;
  toStation: Station;
  fromStation: Station;
  /** Owned by the parent, whose card header renders the day-filter control. */
  dayFilter: DayFilter;
}

export const TravelTimesAggregateWrapper = ({
  query,
  toStation,
  fromStation,
  dayFilter,
}: TravelTimesAggregateWrapperProps) => {
  const { startDate, endDate } = useDateRange();
  const allData = useMemo(
    () => query.data?.by_date.filter((datapoint) => datapoint.peak === 'all') ?? [],
    [query.data]
  );

  const traveltimesData = useMemo(() => {
    if (dayFilter === 'all') return allData;
    return filterByDayType(allData, dayFilter);
  }, [allData, dayFilter]);

  const comparisonData = useMemo(() => getComparisonData(allData, dayFilter), [allData, dayFilter]);

  const dataReady = !query.isError && query.data && toStation && fromStation;
  if (!dataReady) return <ChartPlaceHolder query={query} />;

  if (traveltimesData.length < 1)
    return <NoDataNotice shutdownScope="trip" metric="traveltimes" filtered={allData.length > 0} />;

  // The summary covers every trip; without it (a range fetched in chunks, or an older cached
  // response) the stats fall back to each day's median.
  const tripStats = query.data.summary?.[dayFilter];
  const oppositeStats =
    dayFilter === 'all'
      ? undefined
      : query.data.summary?.[dayFilter === 'weekday' ? 'weekend' : 'weekday'];
  const widgetObjects = tripStats
    ? getTripSummaryWidgets(
        tripStats,
        comparisonData && oppositeStats
          ? { stats: oppositeStats, label: comparisonData.label }
          : undefined
      )
    : getAggDataWidgets(traveltimesData, 'times', comparisonData);
  const caption = tripStats
    ? `Across all ${tripStats.count.toLocaleString()} trips`
    : 'Across each day’s median trip';

  return (
    <>
      <ChartStack>
        <TravelTimesAggregateChart
          startDate={startDate}
          endDate={endDate}
          traveltimes={query.data}
          toStation={toStation}
          fromStation={fromStation}
          timeUnit={'by_date'}
          dayFilter={dayFilter}
          loadingRanges={query.chunks?.pendingRanges}
        />
        {!query.chunks?.pending && <StatStrip widgetObjects={widgetObjects} caption={caption} />}
        <PartialDataNotice query={query} />
      </ChartStack>
    </>
  );
};
