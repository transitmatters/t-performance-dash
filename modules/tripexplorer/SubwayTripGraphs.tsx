import { useTripPage } from '../../common/hooks/usePageParams';
import { newestChunkSubtitle } from '../../common/utils/dateChunks';
import { QueryNameKeys } from '../../common/types/api';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { AggregateChartWrapper } from '../../common/components/charts/AggregateChartWrapper';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import {
  DAY_FILTER_OPTIONS,
  PEAK_TIME_OPTIONS,
  useChartToggle,
} from '../../common/hooks/useChartToggle';
import { getLocationDetails } from '../../common/utils/stations';
import { TravelTimesAggregateWrapper } from '../traveltimes/TravelTimesAggregateWrapper';
import { HeadwaysAggregateWrapper } from '../headways/HeadwaysAggregateWrapper';
import { DwellsAggregateWrapper } from '../dwells/DwellsAggregateWrapper';
import { HeadwaysSingleWrapper } from '../headways/HeadwaysSingleWrapper';
import { DwellsSingleWrapper } from '../dwells/DwellsSingleWrapper';
import { HeadwaysHistogramWrapper } from '../headways/charts/HeadwaysHistogramWrapper';
import { SpeedBetweenStationsSingleWrapper } from '../speed/SpeedBetweenStationsGraphWrapper';
import { SpeedBetweenStationsAggregateWrapper } from '../speed/SpeedBetweenStationsAggregateWrapper';
import { TravelTimesSingleWrapper } from '../traveltimes/TravelTimesSingleWrapper';
import {
  ByVehicleTitle,
  TravelTimesByVehicleWrapper,
} from '../traveltimes/TravelTimesByVehicleWrapper';
import { useTripMetrics } from './useTripMetrics';

export const SubwayTripGraphs = () => {
  const { line, fromStation, toStation, dates } = useTripPage();
  const { value: peakTime, control: peakTimeControl } = useChartToggle(
    'weekday' as const,
    PEAK_TIME_OPTIONS,
    { paramKey: 'peak' }
  );
  const { value: travelTimeDisplay, control: travelTimeControl } = useChartToggle(
    'traveltimes' as const,
    [
      ['traveltimes', 'Travel times'],
      ['speeds', 'Speeds'],
    ],
    // Dropdown, matching the Service card's comparison selector, rather than a segmented toggle.
    { variant: 'select', paramKey: 'ttView' }
  );
  const { value: travelTimesDayFilter, control: travelTimesDayFilterControl } = useChartToggle(
    'all' as const,
    DAY_FILTER_OPTIONS,
    { paramKey: 'ttDays' }
  );
  const { value: headwaysDayFilter, control: headwaysDayFilterControl } = useChartToggle(
    'all' as const,
    DAY_FILTER_OPTIONS,
    { paramKey: 'hwDays' }
  );
  const { value: dwellsDayFilter, control: dwellsDayFilterControl } = useChartToggle(
    'all' as const,
    DAY_FILTER_OPTIONS,
    { paramKey: 'dwDays' }
  );

  const { single, multi } = useTripMetrics(
    'subway',
    fromStation.terminus ? [QueryNameKeys.dwells] : []
  );
  const location = getLocationDetails(fromStation, toStation);

  return (
    <>
      {dates.kind === 'range' ? (
        <>
          <WidgetDiv>
            {travelTimeDisplay === 'speeds' ? (
              <>
                <WidgetTitle
                  title="Speeds"
                  subtitle="Average speed between stops"
                  location={location}
                  line={line}
                  both
                  action={travelTimeControl}
                />
                <SpeedBetweenStationsAggregateWrapper
                  query={multi.traveltimes}
                  fromStation={fromStation}
                  toStation={toStation}
                />
              </>
            ) : (
              <>
                <WidgetTitle
                  title="Travel times"
                  subtitle="Time between stops"
                  location={location}
                  line={line}
                  both
                  action={
                    <>
                      {travelTimeControl}
                      {travelTimesDayFilterControl}
                    </>
                  }
                />
                <TravelTimesAggregateWrapper
                  query={multi.traveltimes}
                  fromStation={fromStation}
                  toStation={toStation}
                  dayFilter={travelTimesDayFilter}
                />
              </>
            )}
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title="Headways"
              subtitle="Time between trains"
              location={location}
              line={line}
              action={headwaysDayFilterControl}
            />

            <HeadwaysAggregateWrapper
              query={multi.headways}
              fromStation={fromStation}
              toStation={toStation}
              dayFilter={headwaysDayFilter}
            />
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title="Time at stations"
              subtitle="How long each train stops (dwell time)"
              location={location}
              line={line}
              action={dwellsDayFilterControl}
            />
            <DwellsAggregateWrapper
              query={multi.dwells}
              fromStation={fromStation}
              toStation={toStation}
              dayFilter={dwellsDayFilter}
            />
          </WidgetDiv>
          <WidgetDiv className="flex flex-col justify-center">
            <WidgetTitle
              title="Travel times by hour"
              subtitle={newestChunkSubtitle(multi.traveltimes.chunks)}
              location={location}
              line={line}
              both
              action={peakTimeControl}
            />
            <AggregateChartWrapper
              startDate={dates.startDate}
              endDate={dates.endDate}
              query={multi.traveltimes}
              toStation={toStation}
              fromStation={fromStation}
              type={'traveltimes'}
              timeUnit={'by_time'}
              peakTime={peakTime === 'weekday'}
            />
          </WidgetDiv>
        </>
      ) : (
        <>
          <WidgetDiv>
            {travelTimeDisplay === 'speeds' ? (
              <>
                <WidgetTitle
                  title="Speeds"
                  subtitle="Average speed between stops"
                  location={location}
                  line={line}
                  both
                  action={travelTimeControl}
                />
                <SpeedBetweenStationsSingleWrapper
                  query={single.traveltimes}
                  fromStation={fromStation}
                  toStation={toStation}
                />
              </>
            ) : (
              <>
                <WidgetTitle
                  title="Travel times"
                  subtitle="Time between stops"
                  location={location}
                  line={line}
                  both
                  action={travelTimeControl}
                />
                <TravelTimesSingleWrapper
                  query={single.traveltimes}
                  fromStation={fromStation}
                  toStation={toStation}
                />
              </>
            )}
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title="Headways"
              subtitle="Time between trains"
              location={location}
              line={line}
            />
            <HeadwaysSingleWrapper
              query={single.headways}
              toStation={toStation}
              fromStation={fromStation}
            />
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title="Time at stations"
              subtitle="How long each train stops (dwell time)"
              location={location}
              line={line}
            />
            <DwellsSingleWrapper
              query={single.dwells}
              toStation={toStation}
              fromStation={fromStation}
            />
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title={<ByVehicleTitle vehicleNoun="Train" />}
              subtitle="Median speed of each train, by car type"
              location={location}
              line={line}
              both
            />
            <TravelTimesByVehicleWrapper
              query={single.traveltimes}
              toStation={toStation}
              fromStation={fromStation}
              vehicleNoun="Train"
            />
          </WidgetDiv>
          <WidgetDiv>
            <WidgetTitle
              title="Headway distribution"
              subtitle="Time between trains"
              location={location}
              line={line}
            />
            <HeadwaysHistogramWrapper
              query={single.headways}
              toStation={toStation}
              fromStation={fromStation}
            />
          </WidgetDiv>
        </>
      )}
    </>
  );
};
