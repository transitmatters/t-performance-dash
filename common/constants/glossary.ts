export type GlossaryId =
  | 'best'
  | 'scheduled-service'
  | 'dropped-trips'
  | 'headway'
  | 'reliability'
  | 'bunched-and-long-gaps'
  | 'delays'
  | 'speed'
  | 'slow-zones'
  | 'ridership'
  | 'statuses'
  | 'frequent-buses'
  | 'time-windows';

export interface GlossaryDetail {
  /** The mode or case this part covers, when the term works differently by mode. */
  label?: string;
  text: string;
}

export interface GlossaryEntry {
  id: GlossaryId;
  term: string;
  /** One plain sentence: what the term means. */
  summary: string;
  /** How it's measured, for readers who want the method. */
  details: GlossaryDetail[];
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'best',
    term: 'Best',
    summary:
      'A line’s strongest stretch at least 3 years ago, which today’s numbers are measured against.',
    details: [
      {
        label: 'Scheduled service',
        text: 'The most trips scheduled in any 12-week stretch at least 3 years ago. A line that has added trips since can pass 100% of its best.',
      },
      {
        label: 'Speed',
        text: 'The fastest 4-week stretch at least 3 years ago, end to end including stops.',
      },
    ],
  },
  {
    id: 'scheduled-service',
    term: 'Scheduled service',
    summary: 'How many trips a line is scheduled to run each day, against its best.',
    details: [
      {
        text: 'Scheduled trips per day (the 12-week median), compared with the most scheduled in any 12-week stretch at least 3 years ago.',
      },
    ],
  },
  {
    id: 'dropped-trips',
    term: 'Dropped trips',
    summary: 'Scheduled trips that didn’t run.',
    details: [
      {
        label: 'Subway',
        text: 'Share of scheduled trips that didn’t run over the last 4 complete weeks, judged at a typical station on each line so a gap in one station’s data can’t skew it. Extra trains the MBTA adds count toward the trips they replace. Each Green Line branch is counted separately.',
      },
      {
        label: 'Bus',
        text: 'Share of scheduled trips with no bus location data at all over the last 4 complete weeks, the same estimate as the bus leaderboard’s dropped trips. A bus whose tracker is off counts as dropped, so this can run a little high. Routes whose missing trips look like tracking gaps are left out, as on the bus leaderboard.',
      },
      {
        label: 'Commuter Rail',
        text: 'Share of scheduled trains the MBTA reports as cancelled over the last 4 complete weeks of its published counts. The MBTA publishes these in batches, so they’re often weeks behind.',
      },
    ],
  },
  {
    id: 'headway',
    term: 'Headway',
    summary: 'The wait between one vehicle and the next at a stop.',
    details: [
      {
        text: 'The scheduled headway is the gap the timetable plans for. Reliability and bunching compare each actual headway with it.',
      },
    ],
  },
  {
    id: 'reliability',
    term: 'Reliability',
    summary: 'How often the wait between vehicles is within 25% of schedule.',
    details: [
      {
        label: 'Subway',
        text: 'Share of headways on time, within 25% of the scheduled headway, at every station except the terminals, over the last 4 complete weeks.',
      },
      {
        label: 'Bus',
        text: 'Share of headways on time, within 25% of the scheduled headway, at mid-route timepoints, over the last 4 complete weeks.',
      },
      {
        label: 'Commuter Rail',
        text: 'Share of trains on time over the last 4 complete weeks, by the MBTA’s measure. Commuter Rail runs to a timetable rather than headways, so this uses the MBTA’s published on-time counts.',
      },
    ],
  },
  {
    id: 'bunched-and-long-gaps',
    term: 'Bunched and long gaps',
    summary: 'Vehicles that come too close together, or too far apart.',
    details: [
      { label: 'Bunched', text: 'A headway of half the scheduled headway or less.' },
      {
        label: 'Long gap',
        text: 'A headway of one and a half times the scheduled headway or more.',
      },
    ],
  },
  {
    id: 'delays',
    term: 'Delays',
    summary: 'How much of the service day has an MBTA delay alert up.',
    details: [
      {
        text: 'Share of the service day, first trip to last, with an MBTA delay alert up, over the last 4 complete weeks. Overlapping alerts count once, and each alert counts for at most 3 hours.',
      },
      { label: 'Bus', text: 'Routes pool together by their service hours.' },
    ],
  },
  {
    id: 'speed',
    term: 'Speed',
    summary:
      'How fast trains run against their best, or how much time slow zones add, whichever is worse. Subway only for now.',
    details: [
      {
        label: 'Speed',
        text: 'Median weekly average speed over 12 weeks, end to end including stops, compared with the fastest 4-week stretch at least 3 years ago.',
      },
      {
        label: 'Slow zones',
        text: 'Average extra time per day that slow zones add to a trip, over the last 12 weeks.',
      },
    ],
  },
  {
    id: 'slow-zones',
    term: 'Slow zones',
    summary: 'Stretches of track where trains run slower than usual.',
    details: [
      {
        text: 'TransitMatters finds slow zones in its own travel time data, as time over each segment’s baseline. The MBTA’s official speed restrictions are a separate list, shown alongside them on the slow zones map.',
      },
    ],
  },
  {
    id: 'ridership',
    term: 'Ridership',
    summary: 'Riders a day, against the same weeks a year earlier.',
    details: [
      {
        text: 'Median riders a day over the latest 4 weeks of counts, against the same weeks a year earlier. Each mode publishes on its own schedule, so the weeks compared differ by mode.',
      },
      { label: 'Frequent buses', text: 'Routes add up.' },
      {
        label: 'Not scored',
        text: 'The T doesn’t control ridership directly, though better service tends to bring riders back, so ridership is shown but left out of a line’s grade.',
      },
    ],
  },
  {
    id: 'statuses',
    term: 'Win, Good and other statuses',
    summary: 'How each measure on the home page is judged.',
    details: [
      {
        label: 'Win and Good',
        text: 'The line clears that measure’s cut-offs. Each line’s card shows the cut-offs for its measures.',
      },
      {
        label: 'Not enough data',
        text: 'The measure applies to this line, but there isn’t enough recent data to judge it.',
      },
      {
        label: 'Not measured',
        text: 'The measure doesn’t apply to this mode, or isn’t tracked for it yet.',
      },
      {
        label: 'Not scored',
        text: 'Shown for context and left out of the line’s grade, like ridership.',
      },
    ],
  },
  {
    id: 'frequent-buses',
    term: 'Frequent buses and all buses',
    summary: 'Two ways the home page groups bus routes.',
    details: [
      { label: 'Frequent buses', text: 'The routes the MBTA designates as Frequent Bus Routes.' },
      { label: 'All buses', text: 'Every MBTA bus route.' },
    ],
  },
  {
    id: 'time-windows',
    term: 'How recent the numbers are',
    summary: 'Most measures cover the last 4 complete weeks.',
    details: [
      {
        text: 'Dropped trips, reliability and delays cover the last 4 complete weeks. Scheduled service and speed use the last 12 weeks. Ridership uses each mode’s latest 4 weeks of published counts, and Commuter Rail cancellations and on-time counts follow the MBTA’s publishing schedule, often weeks behind.',
      },
    ],
  },
];

export const glossaryHref = (id: GlossaryId) => `/glossary/#${id}`;
