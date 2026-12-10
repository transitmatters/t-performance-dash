import type { Line } from '../../common/types/lines';
import type { GlossaryId } from '../../common/constants/glossary';
import type { MetricId } from './types';

/** What a row measures against; each measure explains itself per mode. */
export type RowMode = 'subway' | 'commuterRail' | 'frequentBus' | 'bus' | 'ferry';

// How each measure is judged (direction, thresholds, staleness) lives with the computation in
// data-ingestion (chalicelib/overview), which publishes it on every cell. The full method for each
// measure is in the glossary; these lines only say what it is.
export interface MetricMethod {
  id: MetricId;
  label: string;
  /** For every mode, in the info pill on the column header. One short line. */
  summary: string;
  /** Shown in a cell's detail, one short line per mode; a mode with none isn't measured on this. */
  definitions: Partial<Record<RowMode, string>>;
  /** Where the full method is explained. */
  glossary: GlossaryId;
}

const SERVICE = 'Trips scheduled a day, against the line’s best.';
const HEADWAYS_ON_TIME = 'Waits between vehicles within 25% of schedule.';
const DELAYS = 'Share of the service day under an MBTA delay alert.';
const RIDERSHIP = 'Riders a day against the same weeks a year earlier. Not scored.';

export const METRICS: Record<MetricId, MetricMethod> = {
  service: {
    id: 'service',
    label: 'Scheduled service',
    summary: SERVICE,
    definitions: {
      subway: SERVICE,
      commuterRail: SERVICE,
      frequentBus: SERVICE,
      bus: SERVICE,
      ferry: SERVICE,
    },
    glossary: 'scheduled-service',
  },
  dropped: {
    id: 'dropped',
    label: 'Dropped trips',
    summary: 'Scheduled trips that didn’t run.',
    definitions: {
      subway: 'Scheduled trips no train stopped for.',
      commuterRail: 'Trains the MBTA reports as cancelled.',
      frequentBus: 'Scheduled trips no bus was seen running.',
      bus: 'Scheduled trips no bus was seen running.',
    },
    glossary: 'dropped-trips',
  },
  reliability: {
    id: 'reliability',
    label: 'Reliability',
    summary: `${HEADWAYS_ON_TIME} Commuter Rail uses the MBTA’s on-time rate.`,
    definitions: {
      subway: HEADWAYS_ON_TIME,
      commuterRail: 'Trains on time, by the MBTA’s measure.',
      frequentBus: HEADWAYS_ON_TIME,
      bus: HEADWAYS_ON_TIME,
    },
    glossary: 'reliability',
  },
  delays: {
    id: 'delays',
    label: 'Delays',
    summary: DELAYS,
    definitions: {
      subway: DELAYS,
      frequentBus: DELAYS,
      bus: DELAYS,
    },
    glossary: 'delays',
  },
  speed: {
    id: 'speed',
    label: 'Speed',
    summary: 'Speed against the line’s best, or slow zones, whichever is worse.',
    definitions: {
      subway: 'Speed against the line’s best, or slow zones, whichever is worse.',
    },
    glossary: 'speed',
  },
  ridership: {
    id: 'ridership',
    label: 'Ridership',
    summary: RIDERSHIP,
    definitions: {
      subway: RIDERSHIP,
      commuterRail: RIDERSHIP,
      frequentBus: RIDERSHIP,
      bus: RIDERSHIP,
      ferry: RIDERSHIP,
    },
    glossary: 'ridership',
  },
};

/** The measures each line is scored on, in column order. */
export const SCORED_METRICS: MetricId[] = ['service', 'dropped', 'reliability', 'delays', 'speed'];
/** Shown after the scored measures, set apart, off the route line and left out of the verdict. */
export const UNSCORED_METRICS: MetricId[] = ['ridership'];

export interface RowConfig {
  id: string;
  label: string;
  line: Line;
  mode: RowMode;
  href: string;
}

export const ROWS: RowConfig[] = [
  {
    id: 'red',
    label: 'Red Line',
    line: 'line-red',
    mode: 'subway',
    href: '/red',
  },
  {
    id: 'orange',
    label: 'Orange Line',
    line: 'line-orange',
    mode: 'subway',
    href: '/orange',
  },
  {
    id: 'blue',
    label: 'Blue Line',
    line: 'line-blue',
    mode: 'subway',
    href: '/blue',
  },
  {
    id: 'green',
    label: 'Green Line',
    line: 'line-green',
    mode: 'subway',
    href: '/green',
  },
  {
    id: 'commuter-rail',
    label: 'Commuter Rail',
    line: 'line-commuter-rail',
    mode: 'commuterRail',
    href: '/commuter-rail',
  },
  {
    id: 'frequent-bus',
    label: 'Frequent buses',
    line: 'line-bus',
    mode: 'frequentBus',
    href: '/bus',
  },
  {
    id: 'all-bus',
    label: 'All buses',
    line: 'line-bus',
    mode: 'bus',
    href: '/bus',
  },
  {
    id: 'mattapan',
    label: 'Mattapan Line',
    line: 'line-mattapan',
    mode: 'subway',
    href: '/mattapan',
  },
  {
    id: 'ferry',
    label: 'Ferry',
    line: 'line-ferry',
    mode: 'ferry',
    href: '/ferry/ridership',
  },
];

/** The definition of `metric` for a row's mode, or undefined when that mode isn't measured on it. */
export const definitionFor = (metric: MetricId, rowId: string) => {
  const mode = ROWS.find((row) => row.id === rowId)?.mode;
  return mode ? METRICS[metric].definitions[mode] : undefined;
};

/** A trend smaller than this reads as flat. */
export const NEGLIGIBLE_TREND = 0.02;
/**
 * The same for a change in points from a year earlier (`trendBasis: 'yearAgo'`), like dropped trips,
 * whose cut-offs are a few points apart.
 */
export const NEGLIGIBLE_POINTS = 0.002;
