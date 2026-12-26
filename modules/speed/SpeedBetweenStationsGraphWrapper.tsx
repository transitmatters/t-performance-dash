import type { UseQueryResult } from '@tanstack/react-query';
import type { Station } from '../../common/types/stations';
import { ChartPlaceHolder } from '../../common/components/graphics/ChartPlaceHolder';
import { ChartStack } from '../../common/components/charts/ChartStack';
import type { SingleDayDataPoint } from '../../common/types/charts';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { StatStrip } from '../../common/components/widgets/StatStrip';
import { getSingleDayWidgets } from '../../common/utils/widgets';
import { useLinePage, useSingleDate } from '../../common/hooks/usePageParams';
import { convertToStationSpeedDataset } from './utils/stationSpeed';
import { SpeedBetweenStationsSingleChart } from './charts/SpeedBetweenStationsSingleChart';

interface SpeedBetweenStationsSingleWrapperProps {
  query: UseQueryResult<SingleDayDataPoint[]>;
  toStation: Station;
  fromStation: Station;
}

export const SpeedBetweenStationsSingleWrapper = ({
  query,
  toStation,
  fromStation,
}: SpeedBetweenStationsSingleWrapperProps) => {
  const { date } = useSingleDate();
  const { lineShort } = useLinePage();
  const dataReady = !query.isError && query.data && toStation && fromStation;
  if (!dataReady) return <ChartPlaceHolder query={query} />;
  if (query.data.length < 1) return <NoDataNotice shutdownScope="trip" />;

  const convertedData = convertToStationSpeedDataset(
    lineShort,
    fromStation.station,
    toStation.station,
    query.data
  );

  const widgetObjects = getSingleDayWidgets(convertedData, 'speeds');
  return (
    <ChartStack>
      <SpeedBetweenStationsSingleChart
        date={date}
        traveltimes={convertedData}
        toStation={toStation}
        fromStation={fromStation}
      />
      <StatStrip widgetObjects={widgetObjects} />
    </ChartStack>
  );
};
