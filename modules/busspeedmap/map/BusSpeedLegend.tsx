import { ToggleControl } from '../../../common/hooks/useChartToggle';
import {
  DELAY_COLOR_STOPS,
  DWELL_COLOR,
  DWELL_RADIUS_STOPS,
  FREE_FLOW_HOURS,
  SPEED_COLOR_STOPS,
} from '../constants';
import type { SegmentColorBy, SpeedMeasure } from '../types';
import { formatDwell } from '../utils';
import { LegendInfo, LegendNoSpeed, LegendRamp, LegendRow } from './LegendParts';

interface BusSpeedLegendProps {
  /**
   * Whether the archive on show has a dwell layer, and so running speeds. Archives published
   * before it have arrival-to-arrival speeds with the time at stops counted in.
   */
  hasDwells: boolean;
  /** The speed the map draws, set only for an archive carrying both (see segmentSpeedMeasure). */
  measure?: SpeedMeasure;
  /**
   * The choice between the two speeds, where the archive has both and the map shows speed. Leads
   * the row, after colorByChoice.
   */
  speedChoice?: {
    value: SpeedMeasure;
    setValue: (value: SpeedMeasure) => void;
    options: [SpeedMeasure, string][];
  };
  /** What the map colors segments by: delay only for an archive with free-flow times. */
  colorBy?: SegmentColorBy;
  /** The choice between speed and delay, where the archive has both. Leads the row. */
  colorByChoice?: {
    value: SegmentColorBy;
    setValue: (value: SegmentColorBy) => void;
    options: [SegmentColorBy, string][];
  };
}

/** Delay's ramp reversed, so slow sits on the left in both, in the same red. */
const LEGEND_DELAY_STOPS = DELAY_COLOR_STOPS.toReversed();

/** Dots for 15s, 30s and 60s, drawn as they are at zoom 14, a little over halfway in. */
const LEGEND_DWELLS = DWELL_RADIUS_STOPS.filter(([seconds]) => seconds > 0 && seconds <= 60).map(
  ([seconds, radius]) => ({ seconds, radius: radius * 0.7 })
);

const ITEM = 'flex items-center gap-1.5';

/**
 * The ramp's label is load-bearing. A running speed leaves out the time at stops, which on the MBTA
 * is a large share of a trip, so read as door-to-door speed it looks too fast; an arrival-to-arrival
 * speed counts it, so read as driving speed it looks too slow. It says which.
 */
export const BusSpeedLegend = ({
  hasDwells,
  measure,
  speedChoice,
  colorBy = 'speed',
  colorByChoice,
}: BusSpeedLegendProps) => {
  const isDelay = colorBy === 'delay';
  const isRunning = hasDwells && measure !== 'arrival';
  const stops = isDelay ? LEGEND_DELAY_STOPS : SPEED_COLOR_STOPS;
  return (
    <LegendRow>
      {colorByChoice && (
        <ToggleControl variant="toggle" {...colorByChoice} onChange={colorByChoice.setValue} />
      )}
      {speedChoice && (
        <ToggleControl variant="toggle" {...speedChoice} onChange={speedChoice.setValue} />
      )}
      <LegendRamp
        label={
          isDelay
            ? 'Time vs light traffic'
            : isRunning
              ? 'Speed excl. time at stops, mph'
              : 'Speed incl. time at stops, mph'
        }
        stops={stops}
        formatValue={isDelay ? (value) => `${value}×` : undefined}
        // Wider for delay, whose labels ("1.25×") don't fit a speed's.
        swatchClassName={isDelay ? 'w-10' : undefined}
      />
      {isRunning && (
        <LegendNoSpeed>
          {isDelay ? 'Too short to time, or too few light-traffic trips' : 'Too short to time'}
        </LegendNoSpeed>
      )}
      {hasDwells && (
        <span className={ITEM}>
          Time at stop
          {LEGEND_DWELLS.map(({ seconds, radius }) => (
            <span key={seconds} className="flex items-center gap-1">
              <svg aria-hidden width={radius * 2 + 2} height={radius * 2 + 2}>
                <circle
                  cx={radius + 1}
                  cy={radius + 1}
                  r={radius}
                  fill={DWELL_COLOR}
                  fillOpacity={0.85}
                  stroke="#ffffff"
                />
              </svg>
              {formatDwell(seconds)}
            </span>
          ))}
        </span>
      )}
      <span className={ITEM}>
        <span aria-hidden className="w-6 shrink-0 border-t-2 border-dashed border-stone-500" />
        First and last sections
      </span>
      <LegendInfo label={isDelay ? 'How delay is measured' : 'How these speeds are measured'}>
        <p>
          {isDelay
            ? `How long the median trip took between stops, against the same stretch in light traffic: trips ${FREE_FLOW_HOURS}. Counts any hold-up between stops, from traffic and signals alike, but not time spent at stops.`
            : isRunning
              ? 'Median speed between stops, from pulling away to pulling in. Time spent at stops is left out, and drawn as dots once zoomed in.'
              : 'Median speed from stop to stop, including time spent waiting at the stop — what a rider on board experiences.'}
        </p>
        {hasDwells && !isRunning && (
          <p>Zoomed in, dots show how much of that is time at each stop.</p>
        )}
        <p>
          Zoomed in, dashes mark the first and last sections of most trips, which read differently
          from the rest of a route.
        </p>
      </LegendInfo>
    </LegendRow>
  );
};
