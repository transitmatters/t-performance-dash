import { pickBy } from '@lodash-utils';
import { LINE_OBJECTS } from '../../common/constants/lines';
import type { ReliabilityEmbedChart } from '../../common/constants/staticRoutes';
import { COMMUTER_RAIL_LINE_NAMES } from '../../common/types/lines';
import type { QueryParams, Route } from '../../common/types/router';
import { getEmbedSnippet } from '../../common/utils/embed';
import { stringifySearch } from '../../common/utils/searchParams';

const CHART_NAMES: Record<ReliabilityEmbedChart, (line: Route['line']) => string> = {
  'on-time': (line) =>
    line === 'line-commuter-rail'
      ? 'trains on time'
      : line === 'line-RIDE'
        ? 'completed trips on time'
        : 'headways on time',
  bunching: () => 'headways bunched or with long gaps',
  dropped: (line) => (line === 'line-commuter-rail' ? 'cancelled trains' : 'dropped trips'),
  trips: () => 'trips per day',
  missed: () => 'missed trips and no-shows per day',
  'excess-riders': () => 'riders within 5 and 20 min of baseline',
  'excess-peak': () => 'riders within 5 min, peak and off-peak',
  'excess-time': () => 'excess wait and travel per rider',
};

/** Charts drawn for one subway direction, which keep the page's direction. */
const DIRECTIONAL: ReliabilityEmbedChart[] = [
  'on-time',
  'bunching',
  'excess-riders',
  'excess-peak',
  'excess-time',
];

const reliabilitySearch = (chart: ReliabilityEmbedChart, query: QueryParams) => {
  const keep = ['startDate', 'endDate', 'busRoute', 'crRoute'];
  if (DIRECTIONAL.includes(chart)) keep.push('relDir');
  return stringifySearch(pickBy(query, (_, key) => keep.includes(key)));
};

const getRouteName = ({ line, query }: Pick<Route, 'line' | 'query'>) => {
  if (line === 'line-bus') return query.busRoute ? `Route ${query.busRoute}` : 'MBTA bus';
  if (line === 'line-commuter-rail' && query.crRoute)
    return COMMUTER_RAIL_LINE_NAMES[query.crRoute];
  return line ? LINE_OBJECTS[line].name : 'MBTA';
};

export const getReliabilityEmbedTitle = (
  chart: ReliabilityEmbedChart,
  route: Pick<Route, 'line' | 'query'>
) => `${getRouteName(route)} ${CHART_NAMES[chart](route.line)}`;

/** The Reliability page the embed comes from, for its "view on the dashboard" link. */
export const getReliabilityPageUrl = (
  chart: ReliabilityEmbedChart,
  { linePath, query }: Pick<Route, 'linePath' | 'query'>
) => `${window.location.origin}/${linePath}/reliability/${reliabilitySearch(chart, query)}`;

export const getReliabilityEmbedSnippet = (
  chart: ReliabilityEmbedChart,
  route: Pick<Route, 'line' | 'linePath' | 'query'>
) =>
  getEmbedSnippet(
    `/embed/${route.linePath}/reliability/${chart}/${reliabilitySearch(chart, route.query)}`,
    getReliabilityEmbedTitle(chart, route)
  );
