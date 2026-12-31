import { DataNotes } from '../../common/components/notices/DataNotes';
import { MIN_TRIPS } from './constants';

export const SubwaySpeedDataNotes = () => (
  <DataNotes>
    <p>
      Each stretch’s speed is its median trip, from leaving one station to arriving at the next, so
      time stopped at stations is left out. Distances are along the track, from the MBTA’s published
      distances between stops. A stretch needs at least {MIN_TRIPS} trips to be colored.
    </p>
    <p>
      Weeks run Monday to Sunday, and the current week is built from the days so far. Time of day
      goes by when a train left the station.
    </p>
  </DataNotes>
);
