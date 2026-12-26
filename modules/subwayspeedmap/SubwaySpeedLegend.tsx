import { LegendInfo, LegendNoSpeed, LegendRamp, LegendRow } from '../busspeedmap/map/LegendParts';
import { MIN_TRIPS, SUBWAY_SPEED_COLOR_STOPS } from './constants';

export const SubwaySpeedLegend = () => (
  <LegendRow>
    <LegendRamp label="Speed between stations, mph" stops={SUBWAY_SPEED_COLOR_STOPS} />
    <LegendNoSpeed>Fewer than {MIN_TRIPS} trips</LegendNoSpeed>
    <LegendInfo label="How these speeds are measured">
      <p>
        Median speed from leaving one station to arriving at the next. Time stopped at stations is
        left out.
      </p>
      <p>
        The MBTA records arrivals and departures at points on the track near each station, not at
        the platform. On some short stretches, like Charles/MGH to Kendall/MIT, part of the trip
        gets counted as time at the station, so the speed reads too high.
      </p>
    </LegendInfo>
  </LegendRow>
);
