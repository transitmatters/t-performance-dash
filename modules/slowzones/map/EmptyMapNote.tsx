import dayjs from 'dayjs';

import { PRETTY_DATE_FORMAT } from '../../../common/constants/dates';
import type { SlowZoneResponse } from '../../../common/types/dataPoints';
import { Button } from '../../../common/components/ui/button';
import { getStationPairName } from '../../../common/utils/slowZoneUtils';
import { getParentStationForStopId } from '../../../common/utils/stations';
import { getLastEndedZone } from '../utils';
import type { SlowZonesLineName } from '../types';

interface EmptyMapNoteProps {
  lineName: SlowZonesLineName;
  /** The line's name for a sentence, e.g. "Red Line". */
  lineTitle: string;
  /** The day the map shows, as YYYY-MM-DD. */
  day: string;
  zones: SlowZoneResponse[];
  /**
   * Whether any speed restrictions came back. Their feed is off for now, so an empty list says
   * nothing about the track: only claim there are none when the data is there.
   */
  hasSpeedRestrictionData: boolean;
  mapShown: boolean;
  onToggleMap: () => void;
}

/** A date for a sentence: "Dec 2" this year, "Aug 31, 2025" before it. */
const formatDay = (date: string) =>
  dayjs(date).format(dayjs(date).isSame(dayjs(), 'year') ? 'MMM D' : PRETTY_DATE_FORMAT);

/** A zone's segment, e.g. "North Quincy-JFK/UMass", if both stops are in the station list. */
const getSegmentName = (zone: SlowZoneResponse) => {
  const from = getParentStationForStopId(zone.fr_id, zone.color);
  const to = getParentStationForStopId(zone.to_id, zone.color);
  return from && to ? getStationPairName(from, to, true) : undefined;
};

/**
 * Says a line has no slow zones on the map's day, and when its last one ended, in place of a bare
 * map. The map stays a click away.
 */
export const EmptyMapNote = ({
  lineName,
  lineTitle,
  day,
  zones,
  hasSpeedRestrictionData,
  mapShown,
  onToggleMap,
}: EmptyMapNoteProps) => {
  const lastZone = getLastEndedZone(zones, lineName, day);
  const lastSegment = lastZone && getSegmentName(lastZone);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-sm text-pretty">
        No slow zones{hasSpeedRestrictionData ? ' or speed restrictions' : ''} on the {lineTitle} as
        of {formatDay(day)}.
        {lastZone &&
          (lastSegment ? (
            <>
              {' '}
              {/* Kept whole, so "N. Quincy" doesn't break after "N." */}
              The last one, <span className="whitespace-nowrap">{lastSegment}</span>, ended{' '}
              {formatDay(lastZone.end)}.
            </>
          ) : (
            ` The last one ended ${formatDay(lastZone.end)}.`
          ))}
      </p>
      <Button variant="outline" size="sm" aria-expanded={mapShown} onClick={onToggleMap}>
        {mapShown ? 'Hide map' : 'Show map'}
      </Button>
    </div>
  );
};
