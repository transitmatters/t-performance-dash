import type { RapidTransitLineShort } from '../../../common/types/stations';
import { getFormattedTimeString } from '../../../common/utils/time';
import { PopupSection, Stat, StatList } from '../../busspeedmap/map/PopupParts';
import { MIN_TRIPS } from '../constants';
import type { SegmentSpeed } from '../types';
import { stationName } from '../utils';

interface SegmentPopupContentProps {
  line: RapidTransitLineShort;
  fromStation: string;
  toStation: string;
  speed: SegmentSpeed | undefined;
}

const mph = (value: number) => `${value.toFixed(1)} mph`;

export const SegmentPopupContent = ({
  line,
  fromStation,
  toStation,
  speed,
}: SegmentPopupContentProps) => (
  <div className="text-xs text-stone-900">
    <p className="text-sm leading-snug font-semibold">
      {stationName(line, fromStation)} → {stationName(line, toStation)}
    </p>
    <PopupSection>
      {speed ? (
        <StatList>
          {speed.mph !== undefined && <Stat label="Median speed">{mph(speed.mph)}</Stat>}
          {speed.slowMph !== undefined && speed.fastMph !== undefined && (
            <Stat label="Middle half">
              {speed.slowMph.toFixed(1)}–{mph(speed.fastMph)}
            </Stat>
          )}
          <Stat label="Median time">{getFormattedTimeString(speed.medianSeconds)}</Stat>
          {speed.distanceMiles !== undefined && (
            <Stat label="Distance">{speed.distanceMiles.toFixed(2)} mi</Stat>
          )}
          <Stat label="Trips">{speed.trips.toLocaleString()}</Stat>
        </StatList>
      ) : (
        <p className="text-stone-600">Fewer than {MIN_TRIPS} trips timed here.</p>
      )}
    </PopupSection>
  </div>
);
