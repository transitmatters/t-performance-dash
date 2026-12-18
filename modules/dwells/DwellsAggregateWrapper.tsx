import { useMemo } from 'react';
import type { ChunkedAggregateQueryResult, DayFilter } from '../../common/types/charts';
import type { Station } from '../../common/types/stations';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { PartialDataNotice } from '../../common/components/notices/PartialDataNotice';
import { StatStrip } from '../../common/components/widgets/StatStrip';
import { ChartStack } from '../../common/components/charts/ChartStack';
import { filterByDayType, getAggDataWidgets, getComparisonData } from '../../common/utils/widgets';
import { useDateRange } from '../../common/hooks/usePageParams';
import { DwellsAggregateChart } from './charts/DwellsAggregateChart';
import { DwellsTerminusNotice } from './DwellsTerminusNotice';

interface DwellsAggregateWrapperProps {
  query: ChunkedAggregateQueryResult;
  toStation: Station;
  fromStation: Station;
  /** Owned by the parent, whose card header renders the day-filter control. */
  dayFilter: DayFilter;
}

export const DwellsAggregateWrapper = ({
  query,
  toStation,
  fromStation,
  dayFilter,
}: DwellsAggregateWrapperProps) => {
  const { startDate, endDate } = useDateRange();
  const allData = useMemo(
    () => query.data?.by_date.filter((datapoint) => datapoint.peak === 'all') ?? [],
    [query.data]
  );

  const dwellsData = useMemo(() => {
    if (dayFilter === 'all') return allData;
    return filterByDayType(allData, dayFilter);
  }, [allData, dayFilter]);

  const comparisonData = useMemo(() => getComparisonData(allData, dayFilter), [allData, dayFilter]);

  if (fromStation?.terminus) return <DwellsTerminusNotice />;

  const dataReady = !query.isError && query.data && toStation && fromStation;
  if (!dataReady) return <ChartPlaceHolder query={query} />;

  if (dwellsData.length < 1)
    return <NoDataNotice shutdownScope="trip" metric="dwells" filtered={allData.length > 0} />;

  const widgetObjects = getAggDataWidgets(dwellsData, 'times', comparisonData);

  return (
    <>
      <ChartStack>
        <DwellsAggregateChart
          startDate={startDate}
          endDate={endDate}
          dwells={query.data}
          toStation={toStation}
          fromStation={fromStation}
          dayFilter={dayFilter}
          loadingRanges={query.chunks?.pendingRanges}
        />
        {!query.chunks?.pending && (
          <StatStrip widgetObjects={widgetObjects} caption="Across each day’s median dwell" />
        )}
        <PartialDataNotice query={query} />
      </ChartStack>
    </>
  );
};
