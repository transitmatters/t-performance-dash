import { objectKeys } from './objects';

/**
 * Titles for exported chart images. A chart's export normally takes the title and subtitle of the
 * widget card around it; these are the fallback for a chart drawn outside a card, such as an embed.
 * Every dataset name a ChartActions row can take has to be listed here.
 */
const CHART_TITLES = {
  headways: 'Headways',
  'headway-distribution': 'Headway distribution',
  traveltimes: 'Travel times',
  traveltimesByHour: 'Travel times by hour',
  dwells: 'Dwells',
  speeds: 'Speed',
  speed: 'Speed',
  ridership: 'Ridership',
  'station-ridership-map': 'Station ridership',
  'bus-stop-ridership-map': 'Stop ridership',
  predictions: 'Arrival predictions',
  'predictions-bins': 'Arrival predictions by bin',
  service: 'Service',
  'service-hours': 'Hours of service',
  'service-by-hour': 'Scheduled service by hour',
  'service-delivered': 'Service delivered',
  slowtime: 'Total slow time',
  'slowzone-segments': 'Slow zone timeline',
  'slowzone-map': 'Line map',
  'delay-totals': 'How much delay',
  'delay-causes': 'What caused it',
  'delays-by-reason': 'How the causes changed',
  'fleet-mix': 'Fleet mix',
  'fleet-pct-new-trains': '% of trips run by new trains',
  'fleet-car-age': 'Average car age',
  'fleet-pct-battery-trips': '% of trips run by battery-electric buses',
  'fleet-bus-age': 'Average bus age',
  'fleet-cab-car-age': 'Average cab car age',
  'reliability-on-time': '% of headways on time',
  'reliability-off-schedule': '% of headways bunched or long gaps',
  'reliability-riders-within': 'Riders within 5 and 20 min of baseline',
  'reliability-riders-peak': 'Riders within 5 min, peak and off-peak',
  'reliability-excess-trip-time': 'Excess wait and travel per rider',
  'reliability-on-time-performance': '% of trips on time',
  'cr-cancelled-trains': '% of trains cancelled',
  'bus-trips-dropped': '% of trips dropped',
  'bus-service': 'Daily trips',
  'ride-trips': 'Trips per day',
  'ride-missed-trips': 'Missed trips and no-shows per day',
  'cr-hours-at-target': 'Hours with a train every 30 minutes',
  'cr-longest-wait': 'Longest wait between trains',
  'cr-trains-per-day': 'Trains per day',
  'cr-service-pattern': 'When trains run',
  'cr-lines-service-pattern': 'Lines against Regional Rail standards',
  'traveltimes-by-vehicle': 'By vehicle',
  'bus-speed-map': 'Bus speed map',
  'bus-route-delay': 'Delay vs light-traffic time',
  'bus-rankings': 'Bus rankings',
} as const;

export type ChartDatasetName = keyof typeof CHART_TITLES;

export const CHART_DATASET_NAMES = objectKeys(CHART_TITLES);

const CHART_SUBTITLES: Partial<Record<ChartDatasetName, string>> = {
  headways: 'Time between trains',
  traveltimes: 'Time between stops',
  dwells: 'Time spent at station',
  speeds: 'Average speed between stops',
  speed: 'Average speed between stops',
  slowtime: 'Time over baseline',
};

export const getChartTitle = (datasetName: ChartDatasetName): string => CHART_TITLES[datasetName];

export interface CardHeading {
  title?: string;
  subtitle?: string;
}

interface ChartHeadingOptions {
  datasetName: ChartDatasetName;
  chartTitle?: string;
  chartSubtitle?: string;
  /** The heading of the widget card the chart sits in, if any. */
  card?: CardHeading;
}

/** An explicit title wins, then the on-screen card heading, then the fallback maps. */
export const resolveChartHeading = ({
  datasetName,
  chartTitle,
  chartSubtitle,
  card,
}: ChartHeadingOptions): { title: string; subtitle?: string } => {
  if (card?.title) {
    return { title: chartTitle ?? card.title, subtitle: chartSubtitle ?? card.subtitle };
  }
  return {
    title: chartTitle ?? getChartTitle(datasetName),
    subtitle: chartSubtitle ?? CHART_SUBTITLES[datasetName],
  };
};
