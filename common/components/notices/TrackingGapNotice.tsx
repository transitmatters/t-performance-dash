import type { TripTotals } from '../../utils/busTripCounts';
import { Notice } from './Notice';

/** For a bus route where few dropped trips have a waiver (see mayIncludeTrackingGaps). */
export const TrackingGapNotice = ({ dropped, waived }: Pick<TripTotals, 'dropped' | 'waived'>) => (
  <Notice variant="warning" title="Some of these may be tracking gaps">
    <p>
      {waived === 0 ? 'None' : `Only ${waived.toLocaleString()}`} of the {dropped.toLocaleString()}{' '}
      trips with no recorded stops {waived === 1 ? 'has' : 'have'} an MBTA waiver, which excuses
      them. Buses that ran without tracking may make this rate too high.
    </p>
  </Notice>
);
