import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { addProtocol, getVersion, LngLatBounds, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { PMTiles, Protocol } from 'pmtiles';
import type { RangeResponse, Source as PMTilesSource } from 'pmtiles';
import Map, { Layer, NavigationControl, Popup, Source } from 'react-map-gl/maplibre';
import type { MapLayerMouseEvent, MapRef } from 'react-map-gl/maplibre';
import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  MapGeoJSONFeature,
  Map as MaplibreMap,
} from 'maplibre-gl';
import { useBusSpeedStops } from '../../../common/api/hooks/busSpeedSegments';
import { useThemeStore } from '../../../common/state/themeStore';
import { getBusRouteDataIds, getBusRouteDisplayName } from '../../../common/constants/lines';
import { getBusRouteStopIds } from '../../../common/utils/stations';
import {
  BOSTON_CENTER,
  BUS_SPEED_STOPS_PATH,
  BUS_STOPS_SOURCE_LAYER,
  DELAY_COLOR_STOPS,
  DWELL_COLOR,
  DWELL_DOTS_MINIMUM_ZOOM,
  DWELL_MINIMUM_ZOOM,
  DWELL_RADIUS_STOPS,
  DWELLS_SOURCE_LAYER,
  MAP_MAX_BOUNDS,
  MIN_TRAVERSALS,
  NETWORK_BOUNDS,
  NO_SPEED_COLOR,
  PMTILES_SOURCE_LAYER,
  SPEED_COLOR_STOPS,
  STATION_LINES,
  STATIONS_SOURCE_LAYER,
  STOP_DWELL_MINIMUM_ZOOM,
} from '../constants';
import type {
  BusDwellProperties,
  BusSpeedSegmentProperties,
  BusStopProperties,
  DayType,
  DirectionFilter,
  Period,
  SegmentColorBy,
  SpeedMeasure,
  StationProperties,
  StopDwell,
  TimeBand,
} from '../types';
import {
  compareRouteNames,
  dwellFromPoint,
  dwellFromSegment,
  isPooledSegment,
  sharedRouteKeys,
  stopDwellsByRoute,
} from '../utils';
import { SegmentPopupContent } from './BusSpeedSegmentPopupContent';
import { BusStopPopupContent, StationPopupContent } from './BusSpeedStopPopupContent';
import { ResetViewControl } from './ResetViewControl';
import { EMPTY_ROUTE, useRouteSegments } from './routeSegments';
import {
  isBusStopProperties,
  isDwellProperties,
  isSegmentProperties,
  isStationProperties,
  layerFieldNames,
} from './featureProperties';
import { findStopBounds } from './stopBounds';

// Registered once at module scope, onto the shared maplibre-gl module. This file is only
// ever reached through BusSpeedMapDetails' `dynamic(..., { ssr: false })` import, so it
// never runs during the static export's Node prerender.
const protocol = new Protocol();
addProtocol('pmtiles', protocol.tile);

// maplibre-gl resolves its worker module at runtime via `new URL('./maplibre-gl-worker.mjs',
// import.meta.url)`, built from a template literal rather than a static path -- webpack's
// `new Worker(new URL(...))` bundling only recognises a literal, so it never bundles that
// file, and `import.meta.url` then points at whatever chunk webpack inlined maplibre-gl's
// code into instead of the real one. Left alone, the worker request 404s and the map never
// paints (basemap included) with no maplibre-level error, just a browser-level "module
// script" MIME-type error. `scripts/copy-maplibre-worker.js` vends fixed, unbundled copies
// into public/maplibre-gl/<version>/ on every install; this just points maplibre at them.
// The version in the path gives each upgrade a new URL, so browsers can't reuse an old worker.
setWorkerUrl(`/maplibre-gl/${getVersion()}/maplibre-gl-worker.mjs`);

/** Serves an archive already held in memory, so maplibre never goes back to the network for it. */
class ArrayBufferSource implements PMTilesSource {
  constructor(
    private readonly key: string,
    private readonly buffer: ArrayBuffer
  ) {}

  getKey() {
    return this.key;
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    return { data: this.buffer.slice(offset, offset + length) };
  }
}

/**
 * Hands the fetched stops archive to the pmtiles protocol under its real URL, and returns that
 * URL as the key it's registered under. A Source pointed at it with pmtiles:// gets this in-memory
 * instance instead of a fetch-backed one of its own.
 */
const registerStopsArchive = (buffer: ArrayBuffer): string => {
  const key = new URL(BUS_SPEED_STOPS_PATH, window.location.origin).toString();
  if (!protocol.get(key)) protocol.add(new PMTiles(new ArrayBufferSource(key, buffer)));
  return key;
};

/**
 * The archive maplibre reads a URL from, registered first if maplibre hasn't asked for it yet, so
 * tiles read here share its header and directories.
 */
const archiveFor = (url: string): PMTiles | undefined => {
  if (!protocol.get(url)) protocol.add(new PMTiles(url));
  return protocol.get(url);
};

// CARTO's Positron, and Dark Matter in dark mode. Free to use with attribution, and already the
// basemap TransitMatters uses in otp-app, so there is no per-load billing to worry about here.
const BASEMAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
const DARK_BASEMAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const SOURCE_ID = 'bus-speed-segments';
const ARROWS_LAYER_ID = 'bus-speed-direction-arrows';
const ARROW_IMAGE_ID = 'bus-speed-direction-arrow';
const HITBOX_LAYER_ID = 'bus-speed-hitbox';
const CASING_LAYER_ID = 'bus-speed-casing';
const STOPS_SOURCE_ID = 'bus-speed-stops';
const STATIONS_LAYER_ID = 'bus-speed-stations';
const BUS_STOPS_LAYER_ID = 'bus-speed-bus-stops';
const STATION_HITBOX_LAYER_ID = 'bus-speed-station-hitbox';
const BUS_STOP_HITBOX_LAYER_ID = 'bus-speed-bus-stop-hitbox';

const ARCHIVE_LAYER_IDS = {
  halo: 'bus-speed-hover-halo',
  casing: CASING_LAYER_ID,
  lines: 'bus-speed-lines',
  hovered: 'bus-speed-hovered-lines',
  hitbox: HITBOX_LAYER_ID,
};

// The selected route below its archive's complete zoom, where the archive's own tiles keep only
// some of its segments (see useRouteSegments).
const ROUTE_SOURCE_ID = 'bus-speed-route';
const ROUTE_LAYER_IDS = {
  halo: 'bus-speed-route-hover-halo',
  casing: 'bus-speed-route-casing',
  lines: 'bus-speed-route-lines',
  hovered: 'bus-speed-route-hovered-lines',
  hitbox: 'bus-speed-route-hitbox',
};

const DWELLS_SOURCE_ID = 'bus-dwells';
const DWELLS_LAYER_ID = 'bus-dwells';
const DWELLS_HITBOX_LAYER_ID = 'bus-dwells-hitbox';

const rampColor = (property: string): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['get', property],
  ...SPEED_COLOR_STOPS.flat(),
];

/** One speed on the ramp, or no data for a segment without it. */
const strictSpeedColor = (property: string): DataDrivenPropertyValueSpecification<string> => [
  'case',
  ['has', property],
  rampColor(property),
  NO_SPEED_COLOR,
];

/**
 * For an archive carrying both speeds, the one picked and only that (see segmentSpeedMeasure in
 * utils.ts). Both on the same ramp, so the two views compare segment for segment.
 */
const SPEED_COLORS: Record<SpeedMeasure, DataDrivenPropertyValueSpecification<string>> = {
  running: strictSpeedColor('p50_running_speed_mph'),
  arrival: strictSpeedColor('p50_speed_mph'),
};

/**
 * For an archive with one speed, or until the map knows which it has: running speed, or arrival
 * to arrival in an archive from before there was one. A segment with neither is too short to time,
 * and drawn as no data.
 */
const ARCHIVE_SPEED_COLOR: DataDrivenPropertyValueSpecification<string> = [
  'case',
  ['has', 'p50_running_speed_mph'],
  rampColor('p50_running_speed_mph'),
  ['has', 'p50_speed_mph'],
  rampColor('p50_speed_mph'),
  NO_SPEED_COLOR,
];

/**
 * Median running time over free-flow running time (see segmentDelay in utils.ts). Only where there's
 * a running speed: a segment too short to time has a few seconds of running time, which would make
 * the ratio noise. Without a free-flow time, as on a route with no late-night service, it's no data.
 */
const delayColor: DataDrivenPropertyValueSpecification<string> = [
  'case',
  [
    'all',
    ['has', 'p50_running_speed_mph'],
    ['has', 'p50_running_time_seconds'],
    ['>', ['coalesce', ['get', 'free_flow_running_time_seconds'], 0], 0],
  ],
  [
    'interpolate',
    ['linear'],
    ['/', ['get', 'p50_running_time_seconds'], ['get', 'free_flow_running_time_seconds']],
    ...DELAY_COLOR_STOPS.flat(),
  ],
  NO_SPEED_COLOR,
];

/** The camera that fits the whole network in view, which depends on the map's current size. */
const networkView = (map: MaplibreMap) => map.cameraForBounds(NETWORK_BOUNDS, { padding: 24 });

/** Stops zooming out once the whole network is in view. Re-run whenever the map resizes. */
const limitZoomOut = (map: MaplibreMap) => {
  const view = networkView(map);
  if (view?.zoom !== undefined) map.setMinZoom(view.zoom);
};

/** Segments thicken with zoom so the network reads as a whole when zoomed out. */
const zoomWidth = (
  atLowZoom: number,
  atMidZoom: number,
  atHighZoom: number
): DataDrivenPropertyValueSpecification<number> => [
  'interpolate',
  ['linear'],
  ['zoom'],
  9,
  atLowZoom,
  13,
  atMidZoom,
  16,
  atHighZoom,
];

const lineWidth = zoomWidth(1.5, 3.5, 6);
/** Below this a dash is too small to read as one, against lines this thin. */
const TERMINAL_DASHES_MIN_ZOOM = 13;
const SOLID_LINE: ExpressionSpecification = ['literal', [1, 0]];
const lineDashes: DataDrivenPropertyValueSpecification<number[]> = [
  'step',
  ['zoom'],
  SOLID_LINE,
  TERMINAL_DASHES_MIN_ZOOM,
  ['case', ['has', 'terminal_section'], ['literal', [1, 2.5]], SOLID_LINE],
];
const casingWidth = zoomWidth(3.5, 5.5, 8);
const hoverHaloWidth = zoomWidth(7, 11, 16);
/** The hovered segment, redrawn a touch wider than the rest so it reads as the one picked out. */
const hoveredLineWidth = zoomWidth(2.5, 4.5, 7.5);
/**
 * Every other segment fades back while one is hovered, so the hovered one stands out where several
 * cross or run side by side. A constant rather than an expression on the hovered segment: changing
 * a data-driven paint value makes maplibre lay every tile out again, on each mouse move.
 */
const DIMMED_SEGMENT_OPACITY = 0.35;
const OPACITY_TRANSITION = { duration: 150, delay: 0 };
/** A filter no feature passes, for the hovered layer with nothing hovered. */
const NO_FEATURES: ExpressionSpecification = ['boolean', false];

/** Below this the segments are too short and dense for arrows to read as anything but noise. */
const ARROWS_MIN_ZOOM = 13;
const arrowSize: DataDrivenPropertyValueSpecification<number> = [
  'interpolate',
  ['linear'],
  ['zoom'],
  ARROWS_MIN_ZOOM,
  0.7,
  16,
  1,
  // The leaderboard dialog zooms to 18 on a single segment, where the arrow is the point.
  18,
  1.3,
];

/**
 * A right-pointing chevron, drawn here rather than shipped as a file. A line-placed symbol's
 * icon is rotated so its +x axis follows the line's own drawing order, and every segment is
 * cut from its pattern's shape from-stop to to-stop, so this points the way the bus travels.
 * White on a dark edge, so it reads against every colour on the speed ramp.
 */
const addArrowImage = (map: MaplibreMap) => {
  if (map.hasImage(ARROW_IMAGE_ID)) return;
  const pixelRatio = 2;
  const size = 16 * pixelRatio;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;

  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(size * 0.3, size * 0.18);
  context.lineTo(size * 0.68, size * 0.5);
  context.lineTo(size * 0.3, size * 0.82);
  context.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  context.lineWidth = 5 * pixelRatio;
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2.5 * pixelRatio;
  context.stroke();

  map.addImage(ARROW_IMAGE_ID, context.getImageData(0, 0, size, size), { pixelRatio });
};

/**
 * Single-line stations take their line's colour. Stations on more than one line (`lines` is
 * comma-joined, e.g. "Red,Green") are drawn white with a dark ring, the usual map convention
 * for a transfer.
 */
const stationColor = (): DataDrivenPropertyValueSpecification<string> => {
  // Split off so the type sees the one label `match` requires.
  const [[firstLine, { color: firstColor }], ...otherLines] = Object.entries(STATION_LINES);
  return [
    'case',
    ['in', ',', ['get', 'lines']],
    '#ffffff',
    [
      'match',
      ['get', 'lines'],
      firstLine,
      firstColor,
      ...otherLines.flatMap(([line, { color }]) => [line, color]),
      '#6b7280',
    ],
  ];
};

const stationStrokeColor: DataDrivenPropertyValueSpecification<string> = [
  'case',
  ['in', ',', ['get', 'lines']],
  '#1c1c1c',
  '#ffffff',
];

const zoomRadius = (
  atZoom: number,
  radius: number,
  atHighZoom: number,
  highRadius: number
): DataDrivenPropertyValueSpecification<number> => [
  'interpolate',
  ['linear'],
  ['zoom'],
  atZoom,
  radius,
  atHighZoom,
  highRadius,
];

const stationRadius = zoomRadius(8, 2, 16, 7);
const busStopRadius = zoomRadius(11, 1.5, 16, 4);
// A few pixels past the drawn dot -- bus stops are only 3-8px across, too fine to hover.
const stationHitRadius = zoomRadius(8, 6, 16, 11);
const busStopHitRadius = zoomRadius(11, 5, 16, 8);
// The hovered stop is redrawn above the segments, a little larger, so it isn't lost under them.
const hoveredStationRadius = zoomRadius(8, 4, 16, 9);
const hoveredBusStopRadius = zoomRadius(11, 4, 16, 6);

/** MBTA bus brand yellow (COLORS.mbta.bus) -- stands out against the speed ramp and the
 * basemap alike, and reads as "bus" rather than an arbitrary selection color. */
const HOVER_HALO_COLOR = '#FFC72C';

/**
 * Dwell dots are sized by median dwell (DWELL_RADIUS_STOPS, at zoom 16) and shrink as the map
 * zooms out.
 */
const dwellRadiusAt = (scale: number, extra: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['get', 'median_dwell_seconds'],
  ...DWELL_RADIUS_STOPS.flatMap(([seconds, radius]) => [seconds, radius * scale + extra]),
];
/** The dot's radius, or with `extra`, a few pixels past it to hover by. */
const dwellRadiusWith = (extra: number): DataDrivenPropertyValueSpecification<number> => [
  'interpolate',
  ['linear'],
  ['zoom'],
  DWELL_DOTS_MINIMUM_ZOOM,
  dwellRadiusAt(0.4, extra),
  14,
  dwellRadiusAt(0.7, extra),
  16,
  dwellRadiusAt(1, extra),
];
const dwellRadius = dwellRadiusWith(0);
const dwellHitRadius = dwellRadiusWith(3);

interface SegmentLayersOptions {
  ids: typeof ARCHIVE_LAYER_IDS;
  /** The archive's layer, or none for a GeoJSON source. */
  sourceLayer?: string;
  zooms: { minzoom: number } | { maxzoom: number };
  filter: ExpressionSpecification;
  hitboxFilter: ExpressionSpecification;
  hoveredFilter?: ExpressionSpecification;
  /** Whether a segment is hovered, which fades the rest back. */
  dimmed: boolean;
  /** The halo mounts on hover, after the rest, so it needs this to land beneath them. */
  haloBeforeId: string;
  /** Drawn between the lines and their hitbox. */
  extra?: ReactElement | false;
  /**
   * A speed colour (SPEED_COLORS or ARCHIVE_SPEED_COLOR) or delayColor, for the lines and the
   * hovered one.
   */
  lineColor: DataDrivenPropertyValueSpecification<string>;
}

/**
 * The segments as drawn, from the archive or from the selected route's own source. An array rather
 * than a component: a Source creates its layers as it re-renders, which a memoized component's
 * layers would sit out, landing later than the stops that slot beneath them.
 */
const segmentLayers = ({
  ids,
  sourceLayer,
  zooms,
  filter,
  hitboxFilter,
  hoveredFilter,
  dimmed,
  haloBeforeId,
  extra,
  lineColor,
}: SegmentLayersOptions): ReactElement[] => {
  const opacity = dimmed ? DIMMED_SEGMENT_OPACITY : 1;
  const shared = { ...(sourceLayer && { 'source-layer': sourceLayer }), ...zooms };
  return [
    // A glow around the hovered segment, beneath the stop dots and every segment layer so it
    // doesn't cover them.
    hoveredFilter && (
      <Layer
        key={ids.halo}
        id={ids.halo}
        type="line"
        {...shared}
        filter={hoveredFilter}
        beforeId={haloBeforeId}
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{ 'line-color': HOVER_HALO_COLOR, 'line-width': hoverHaloWidth }}
      />
    ),
    // A dark casing under the ramp. Positron is nearly white, so the pale middle of the speed
    // scale would otherwise disappear into the basemap.
    <Layer
      key={ids.casing}
      id={ids.casing}
      type="line"
      {...shared}
      filter={filter}
      layout={{ 'line-cap': 'round', 'line-join': 'round' }}
      paint={{
        'line-color': 'rgba(0, 0, 0, 0.35)',
        'line-width': casingWidth,
        'line-opacity': opacity,
        'line-opacity-transition': OPACITY_TRANSITION,
      }}
    />,
    <Layer
      key={ids.lines}
      id={ids.lines}
      type="line"
      {...shared}
      filter={filter}
      layout={{ 'line-cap': 'round', 'line-join': 'round' }}
      paint={{
        'line-color': lineColor,
        'line-width': lineWidth,
        'line-dasharray': lineDashes,
        'line-opacity': opacity,
        'line-opacity-transition': OPACITY_TRANSITION,
      }}
    />,
    // The hovered segment again, at full strength above the faded rest. Always mounted, so it
    // keeps its place in the stack rather than landing on top of the stops and arrows on hover.
    <Layer
      key={ids.hovered}
      id={ids.hovered}
      type="line"
      {...shared}
      filter={hoveredFilter ? ['all', filter, hoveredFilter] : NO_FEATURES}
      layout={{ 'line-cap': 'round', 'line-join': 'round' }}
      paint={{
        'line-color': lineColor,
        'line-width': hoveredLineWidth,
        'line-dasharray': lineDashes,
      }}
    />,
    extra,
    // Invisible and deliberately fat: the drawn segments are a few pixels wide, which is far too
    // fine a target to hover reliably.
    <Layer
      key={ids.hitbox}
      id={ids.hitbox}
      type="line"
      {...shared}
      filter={hitboxFilter}
      paint={{ 'line-color': '#000000', 'line-opacity': 0, 'line-width': 14 }}
    />,
  ].filter((layer): layer is ReactElement => Boolean(layer));
};

type Hovered = { longitude: number; latitude: number; anchor: 'top-left' | 'bottom-left' } & (
  | {
      kind: 'segment';
      segments: BusSpeedSegmentProperties[];
      /** The first stop's dwell, one per route, where the speed on show counts it. */
      dwells?: StopDwell[];
    }
  | { kind: 'station'; properties: StationProperties }
  | { kind: 'busStop' | 'dwell'; properties: BusStopProperties; dwells?: StopDwell[] }
);

/**
 * What each hoverable layer shows, and its rank when several are under the cursor, lowest
 * first. Stops win over segments: every bus stop sits at a segment's end, inside the segment's
 * fat hitbox, so segment-first would make stops unhoverable.
 *
 * Poles and dwell dots share a rank, and the nearer one wins. A dot sits on the line itself, in
 * the middle of the street, so on a wide one (Massachusetts Ave in Central Square, at zoom 15) the
 * poles on either side are each a few pixels from it. Either fixed order would hand one of them
 * the other's popup.
 */
const HOVER_LAYERS: Record<string, { kind: Hovered['kind']; rank: number }> = {
  [STATION_HITBOX_LAYER_ID]: { kind: 'station', rank: 0 },
  [BUS_STOP_HITBOX_LAYER_ID]: { kind: 'busStop', rank: 1 },
  [DWELLS_HITBOX_LAYER_ID]: { kind: 'dwell', rank: 1 },
  [HITBOX_LAYER_ID]: { kind: 'segment', rank: 2 },
  [ROUTE_LAYER_IDS.hitbox]: { kind: 'segment', rank: 2 },
};
const INTERACTIVE_LAYER_IDS = Object.keys(HOVER_LAYERS);

/** The hovered feature: the lowest rank under the cursor, and of points, the nearest. */
const topHovered = (event: MapLayerMouseEvent): MapGeoJSONFeature | undefined => {
  const distance = (feature: MapGeoJSONFeature) => {
    if (feature.geometry.type !== 'Point') return 0;
    const [longitude, latitude] = feature.geometry.coordinates;
    const point = event.target.project([longitude, latitude]);
    return Math.hypot(point.x - event.point.x, point.y - event.point.y);
  };
  return (event.features ?? [])
    .filter((feature) => feature.layer.id in HOVER_LAYERS)
    .map((feature) => ({ feature, rank: HOVER_LAYERS[feature.layer.id].rank }))
    .toSorted((a, b) => a.rank - b.rank || distance(a.feature) - distance(b.feature))[0]?.feature;
};

/**
 * Every route on the hovered segment, in route order, after the pooled feature standing in for
 * them where there is one. Routes sharing a street run exactly over one another (SL4 and SL5
 * along Washington St, say), so the topmost feature alone would hide the rest. Matched on the
 * stop pair rather than taking everything under the cursor, which near a stop also catches the
 * next segment along and any cross street; one per route, since a segment crossing a tile
 * boundary comes back once per tile.
 */
const segmentsSharingStops = (
  features: MapGeoJSONFeature[],
  hovered: BusSpeedSegmentProperties
): BusSpeedSegmentProperties[] => {
  const matches = features
    .filter((feature) => HOVER_LAYERS[feature.layer.id]?.kind === 'segment')
    .map((feature) => feature.properties)
    .filter(isSegmentProperties)
    .filter(
      (segment) =>
        segment.direction_id === hovered.direction_id &&
        segment.from_stop_name === hovered.from_stop_name &&
        segment.to_stop_name === hovered.to_stop_name
    );
  return matches
    .filter(
      (segment, index) =>
        matches.findIndex((other) => other.route_id === segment.route_id) === index
    )
    .toSorted(
      (a, b) =>
        Number(isPooledSegment(b)) - Number(isPooledSegment(a)) ||
        compareRouteNames(getBusRouteDisplayName(a.route_id), getBusRouteDisplayName(b.route_id))
    );
};

interface SegmentStops {
  from: string;
  to: string;
}

interface BusSpeedMapViewProps {
  pmtilesUrl: string;
  /**
   * The dwell archive beside the segments. Missing for archives published before there was one,
   * whose segments carry their first stop's dwell instead.
   */
  dwellsUrl?: string;
  period: Period;
  dayType: DayType;
  timeBand: TimeBand;
  direction: DirectionFilter;
  /**
   * A raw route_id or a curated BusRoute label; composites like 114/116/117 or
   * SL1/SL2/SL3/SLW show every route_id behind them (see getBusRouteDataIds).
   */
  routeFilter?: string;
  /**
   * Narrows routeFilter+direction down to exactly one segment -- used by the leaderboard's
   * single-segment dialog, which has no route/direction toggles of its own and just pins
   * these straight from the clicked row. Requires routeFilter to also be set.
   */
  segmentStops?: SegmentStops;
  /**
   * The speed to draw, only for an archive carrying both, which the caller learns from
   * onArchiveFields. Unset, each segment is drawn by the speed the archive has.
   */
  speedMeasure?: SpeedMeasure;
  /** Hands back the properties the archive's segments can carry, once its metadata is read. */
  onArchiveFields?: (pmtilesUrl: string, fields: string[]) => void;
  /** Delay only for an archive with free-flow times (see useBusSpeedSegmentsHasFreeFlow). */
  colorBy?: SegmentColorBy;
  /**
   * Zooms on Ctrl/⌘-scroll and pans with two fingers, so an embed doesn't catch the scroll of the
   * article around it.
   */
  cooperativeGestures?: boolean;
}

export const BusSpeedMapView = ({
  pmtilesUrl,
  dwellsUrl,
  period,
  dayType,
  timeBand,
  direction,
  routeFilter,
  segmentStops,
  speedMeasure,
  onArchiveFields,
  colorBy = 'speed',
  cooperativeGestures = false,
}: BusSpeedMapViewProps) => {
  const [hovered, setHovered] = useState<Hovered | undefined>();
  // The arrow layer only mounts once its image exists: maplibre drops a symbol whose icon is
  // missing when its tile is laid out, and wouldn't lay that tile out again just for the image.
  const [arrowImageReady, setArrowImageReady] = useState(false);
  const isDark = useThemeStore((state) => state.theme === 'dark');
  const mapRef = useRef<MapRef>(null);
  const routeIds = useMemo(
    () => (routeFilter ? getBusRouteDataIds(routeFilter) : undefined),
    [routeFilter]
  );
  // Finds a retired route's stops, which the stops archive no longer lists it at.
  const routeStopIds = useMemo(
    () => (routeFilter ? getBusRouteStopIds(routeFilter) : undefined),
    [routeFilter]
  );
  // Every feature of the selected routes, including the pooled ones standing in for several of
  // them on a shared stop pair (see routeClauses below). The fly-to needs those: at the lowest
  // zooms, which it fits a route from, tippecanoe keeps them over the lines they stand in for.
  const routeFilterClause = useMemo<ExpressionSpecification | undefined>(
    () =>
      routeIds
        ? ['in', ['get', 'route_id'], ['literal', [...routeIds, ...sharedRouteKeys(routeIds)]]]
        : undefined,
    [routeIds]
  );

  // Bus stops follow the route filter, so a selected route's stops aren't lost among every
  // other route's. `routes` is a comma-joined string, and a bare `in` would let "1" match
  // inside "111" -- comma-wrapping both sides makes it an exact match.
  const busStopsFilter = useMemo<ExpressionSpecification | undefined>(
    () =>
      routeIds
        ? [
            'any',
            ...routeIds.map((routeId): ExpressionSpecification => [
              'in',
              `,${routeId},`,
              ['concat', ',', ['get', 'routes'], ','],
            ]),
          ]
        : undefined,
    [routeIds]
  );

  // Undefined until the archive loads, and for good if it's missing or fails -- the stops are
  // context only, so the map carries on without them.
  const { data: stopsArchive } = useBusSpeedStops();
  const stopsKey = useMemo(
    () => (stopsArchive ? registerStopsArchive(stopsArchive) : undefined),
    [stopsArchive]
  );
  // The stops slot beneath the lowest segment layer, so they wait for it: the sources add their
  // layers as each re-renders, in no fixed order.
  const [segmentLayersAdded, setSegmentLayersAdded] = useState(false);
  const stopsUrl = stopsKey && segmentLayersAdded ? `pmtiles://${stopsKey}` : undefined;

  // The archive maplibre reads, so this shares its header rather than fetching another.
  useEffect(() => {
    if (!onArchiveFields) return undefined;
    let cancelled = false;
    archiveFor(pmtilesUrl)
      ?.getMetadata()
      .then((metadata) => {
        if (!cancelled)
          onArchiveFields(pmtilesUrl, layerFieldNames(metadata, PMTILES_SOURCE_LAYER));
      })
      // Left to running speed, which every archive since the dwell layer has.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pmtilesUrl, onArchiveFields]);

  // Kept as of the end of each zoom, for the route's own lines below.
  const [zoom, setZoom] = useState<number>();

  const routeLines = useRouteSegments({
    archiveFor,
    pmtilesUrl,
    stopsKey,
    routeIds: segmentStops ? undefined : routeIds,
    routeStopIds,
    zoom,
  });

  const speedColor = speedMeasure ? SPEED_COLORS[speedMeasure] : ARCHIVE_SPEED_COLOR;
  const lineColor = colorBy === 'delay' ? delayColor : speedColor;

  // Which routes' lines are drawn, and which can be hovered. Where every route on a shared stop
  // pair is selected (as they all are with no route picked), the pair's pooled feature is drawn
  // in place of each route's own line, so its colour is all their trips together rather than
  // whichever route happens to be on top. The routes it stands in for stay hoverable beneath
  // it, so the popup can list them. Tiles from before the pipeline pooled anything have no
  // shared_routes, so they draw every route as they always did.
  const routeClauses = useMemo<{
    drawn: ExpressionSpecification;
    hoverable?: ExpressionSpecification;
  }>(() => {
    const isPooled: ExpressionSpecification = ['==', ['get', 'route_id'], ['get', 'shared_routes']];
    if (!routeIds) {
      return {
        drawn: ['any', ['!', ['has', 'shared_routes']], isPooled],
      };
    }
    const pooledIds = sharedRouteKeys(routeIds);
    const isStoodInFor: ExpressionSpecification = [
      'in',
      ['coalesce', ['get', 'shared_routes'], ''],
      ['literal', pooledIds],
    ];
    return {
      drawn: [
        'any',
        ['all', ['in', ['get', 'route_id'], ['literal', routeIds]], ['!', isStoodInFor]],
        ['in', ['get', 'route_id'], ['literal', pooledIds]],
      ],
      hoverable: routeFilterClause,
    };
  }, [routeIds, routeFilterClause]);

  // The time band and day type on show, for segments and dwell points alike.
  const bandClauses = useMemo<ExpressionSpecification[]>(() => {
    const clauses: ExpressionSpecification[] = [['==', ['get', 'time_band'], timeBand]];
    // Daily features carry no `day_type` at all (a single day is already wholly one type),
    // so this clause only applies to weekly/monthly tiles.
    if (period !== 'daily') clauses.push(['==', ['get', 'day_type'], dayType]);
    return clauses;
  }, [timeBand, period, dayType]);

  // The slice of the data on show, whichever segments of it are drawn.
  const sliceClauses = useMemo<ExpressionSpecification[]>(
    () => [['>=', ['get', 'n_traversals'], MIN_TRAVERSALS], ...bandClauses],
    [bandClauses]
  );

  // Dwell points have no pooled rows, so a route filter is just their own route_ids.
  const dwellSliceClauses = useMemo<ExpressionSpecification[]>(
    () => [
      ['>=', ['get', 'n_dwells'], MIN_TRAVERSALS],
      ...bandClauses,
      ...(routeIds
        ? [['in', ['get', 'route_id'], ['literal', routeIds]] satisfies ExpressionSpecification]
        : []),
    ],
    [bandClauses, routeIds]
  );

  // The dots drawn: the direction on show, like the segments, and in segment-focus mode just the
  // segment's two stops.
  const dwellFilter = useMemo<ExpressionSpecification>(
    () => [
      'all',
      ...dwellSliceClauses,
      ['==', ['get', 'direction_id'], direction === 'inbound' ? 1 : 0],
      ...(segmentStops
        ? [
            [
              'in',
              ['get', 'stop_name'],
              ['literal', [segmentStops.from, segmentStops.to]],
            ] satisfies ExpressionSpecification,
          ]
        : []),
    ],
    [dwellSliceClauses, direction, segmentStops]
  );

  const [filter, hitboxFilter] = useMemo<[ExpressionSpecification, ExpressionSpecification]>(() => {
    const clauses: ExpressionSpecification[] = [...sliceClauses];
    if (segmentStops) {
      clauses.push(['==', ['get', 'from_stop_name'], segmentStops.from]);
      clauses.push(['==', ['get', 'to_stop_name'], segmentStops.to]);
    }
    // GTFS direction_id: 0 is outbound, 1 is inbound -- matches the hover popup below.
    clauses.push(['==', ['get', 'direction_id'], direction === 'inbound' ? 1 : 0]);
    const withRoutes = (routeClause?: ExpressionSpecification): ExpressionSpecification => [
      'all',
      ...clauses,
      ...(routeClause ? [routeClause] : []),
    ];
    return [withRoutes(routeClauses.drawn), withRoutes(routeClauses.hoverable)];
  }, [sliceClauses, routeClauses, segmentStops, direction]);

  // Identifies the exact hovered features (one per route on the segment) so the halo layer
  // below can single them out -- the same route_id/direction_id/from/to tuple used as a
  // segment's natural key elsewhere (e.g. BusSpeedSegmentLeaderboard's list key).
  const hoveredFilter = useMemo<ExpressionSpecification | undefined>(() => {
    if (hovered?.kind !== 'segment') return undefined;
    const [{ direction_id, from_stop_name, to_stop_name }] = hovered.segments;
    return [
      'all',
      ['in', ['get', 'route_id'], ['literal', hovered.segments.map((segment) => segment.route_id)]],
      ['==', ['get', 'direction_id'], direction_id],
      ['==', ['get', 'from_stop_name'], from_stop_name],
      ['==', ['get', 'to_stop_name'], to_stop_name],
    ];
  }, [hovered]);

  // A stop's dwell, whichever way the direction toggle points: stops are drawn for both
  // directions, so their popups should be too. Read off the dwell points at the stop, or in an
  // archive from before there were any, off the segments leaving it. Undefined until the whole
  // list can be read, below the zoom that holds every stop or while tiles are loading.
  const stopDwells = (map: MaplibreMap, stopId: string): StopDwell[] | undefined => {
    const minimumZoom = dwellsUrl ? DWELL_MINIMUM_ZOOM : STOP_DWELL_MINIMUM_ZOOM;
    if (map.getZoom() < minimumZoom || !map.areTilesLoaded()) return undefined;
    if (dwellsUrl) {
      const points = map.querySourceFeatures(DWELLS_SOURCE_ID, {
        sourceLayer: DWELLS_SOURCE_LAYER,
        filter: ['all', ...dwellSliceClauses, ['==', ['get', 'stop_id'], stopId]],
      });
      return stopDwellsByRoute(
        points
          .map((f) => f.properties)
          .filter(isDwellProperties)
          .map(dwellFromPoint)
      );
    }
    const segments = map.querySourceFeatures(SOURCE_ID, {
      sourceLayer: PMTILES_SOURCE_LAYER,
      filter: [
        'all',
        ...sliceClauses,
        ['==', ['get', 'from_stop_id'], stopId],
        ...(routeFilterClause ? [routeFilterClause] : []),
      ],
    });
    return stopDwellsByRoute(
      segments
        .map((f) => f.properties)
        .filter(isSegmentProperties)
        .map(dwellFromSegment)
    );
  };

  // The dwell at a segment's first stop, one per route, for the popup of a speed that counts it:
  // arrival to arrival, in an archive with both speeds, whose segments no longer carry the dwell
  // or the stop's id. Matched on the stop's name, which another stop of the route can share
  // (Massachusetts Ave @ Albany St is two, miles apart), so each route's nearest to the cursor
  // speaks for it. Undefined until every dwell tile in view can be read.
  const fromStopDwells = (
    map: MaplibreMap,
    segment: BusSpeedSegmentProperties,
    cursor: { lng: number; lat: number }
  ): StopDwell[] | undefined => {
    if (!dwellsUrl || speedMeasure !== 'arrival') return undefined;
    if (map.getZoom() < DWELL_MINIMUM_ZOOM || !map.areTilesLoaded()) return undefined;
    const nearest = new globalThis.Map<string, { dwell: StopDwell; distance: number }>();
    map
      .querySourceFeatures(DWELLS_SOURCE_ID, {
        sourceLayer: DWELLS_SOURCE_LAYER,
        filter: [
          'all',
          ...dwellSliceClauses,
          ['==', ['get', 'direction_id'], segment.direction_id],
          ['==', ['get', 'stop_name'], segment.from_stop_name],
        ],
      })
      .forEach(({ geometry, properties }) => {
        if (geometry.type !== 'Point' || !isDwellProperties(properties)) return;
        const [longitude, latitude] = geometry.coordinates;
        const distance = Math.hypot(longitude - cursor.lng, latitude - cursor.lat);
        const current = nearest.get(properties.route_id);
        if (!current || distance < current.distance)
          nearest.set(properties.route_id, { dwell: dwellFromPoint(properties), distance });
      });
    return [...nearest.values()].map(({ dwell }) => dwell);
  };

  // The pole a dwell dot belongs to, for its name and routes. Falls back to what the dot itself
  // knows where the pole isn't loaded, or the stops archive is missing.
  const busStopFor = (map: MaplibreMap, dwell: BusDwellProperties): BusStopProperties => {
    const [pole] = stopsUrl
      ? map.querySourceFeatures(STOPS_SOURCE_ID, {
          sourceLayer: BUS_STOPS_SOURCE_LAYER,
          filter: ['==', ['get', 'stop_id'], dwell.stop_id],
        })
      : [];
    const poleProperties: unknown = pole?.properties;
    return isBusStopProperties(poleProperties)
      ? poleProperties
      : { stop_id: dwell.stop_id, stop_name: dwell.stop_name, routes: dwell.route_id };
  };

  const onMouseMove = (event: MapLayerMouseEvent) => {
    const feature = topHovered(event);
    if (!feature) {
      setHovered(undefined);
      return;
    }
    const { kind } = HOVER_LAYERS[feature.layer.id];
    const featureProperties: unknown = feature.properties;
    const position = {
      longitude: event.lngLat.lng,
      latitude: event.lngLat.lat,
      // Grows away from the nearer top or bottom edge, so a tall popup (several routes on one
      // segment, on a short phone-sized map) isn't cut off by it.
      anchor:
        event.point.y < event.target.getContainer().clientHeight / 2
          ? ('top-left' as const)
          : ('bottom-left' as const),
    };
    if (kind === 'segment') {
      if (!isSegmentProperties(featureProperties)) {
        setHovered(undefined);
        return;
      }
      const segments = segmentsSharingStops(event.features ?? [], featureProperties);
      // Kept while the mouse stays on the segment, like a stop's below.
      const [previous] = hovered?.kind === 'segment' ? hovered.segments : [];
      const sameSegment =
        hovered?.kind === 'segment' &&
        previous.direction_id === featureProperties.direction_id &&
        previous.from_stop_name === featureProperties.from_stop_name &&
        previous.to_stop_name === featureProperties.to_stop_name
          ? hovered
          : undefined;
      const dwells =
        sameSegment?.dwells ?? fromStopDwells(event.target, featureProperties, event.lngLat);
      setHovered({ kind, ...position, segments, dwells });
    } else if (kind === 'busStop' || kind === 'dwell') {
      const isStop = kind === 'dwell' ? isDwellProperties : isBusStopProperties;
      if (!isStop(featureProperties)) {
        setHovered(undefined);
        return;
      }
      const stopId = featureProperties.stop_id;
      // Kept while the mouse stays on the stop, which it moves on far more often than it leaves:
      // the lookup takes about 40ms at zoom 12 downtown.
      const sameStop =
        hovered?.kind === kind && hovered.properties.stop_id === stopId ? hovered : undefined;
      const properties =
        sameStop?.properties ??
        (isDwellProperties(featureProperties)
          ? busStopFor(event.target, featureProperties)
          : featureProperties);
      const dwells = sameStop?.dwells ?? stopDwells(event.target, stopId);
      setHovered({ kind, ...position, properties, dwells });
    } else if (isStationProperties(featureProperties)) {
      setHovered({ kind, ...position, properties: featureProperties });
    } else {
      setHovered(undefined);
    }
  };

  const hoveredStopId =
    hovered && hovered.kind !== 'segment' ? hovered.properties.stop_id : undefined;

  const isFirstRender = useRef(true);

  // Cancels whatever fly-to retry is still pending from the previous call to runFocusFlight,
  // if any -- shared across all its call sites (see below) so a stale retry can never land
  // after a newer one has already taken over.
  const cancelPendingFlightRef = useRef<() => void>(() => {});

  // Pans/zooms to the selected route (or, in segment-focus mode, the one selected segment), and
  // back out to the network overview when the filter is cleared. A plain function rather than
  // the effect itself: segment-focus mode needs a second trigger for it (the map's own onLoad,
  // wired up below) to cover the case where the effect first runs before react-map-gl has
  // attached the underlying maplibre-gl instance to the ref -- in which case this silently
  // no-ops via the guard just below, and, for a dialog whose segment is fixed for its whole
  // lifetime, nothing else would ever come along to retry it.
  const runFocusFlight = useCallback(() => {
    cancelPendingFlightRef.current();

    const map = mapRef.current?.getMap();
    if (!map) return;

    if (!routeFilterClause) {
      map.easeTo({
        center: [BOSTON_CENTER.longitude, BOSTON_CENTER.latitude],
        zoom: BOSTON_CENTER.zoom,
        duration: 800,
      });
      return;
    }

    const focusFilterClauses: ExpressionSpecification[] = [routeFilterClause];
    if (segmentStops) {
      focusFilterClauses.push(
        ['==', ['get', 'from_stop_name'], segmentStops.from],
        ['==', ['get', 'to_stop_name'], segmentStops.to],
        ['==', ['get', 'direction_id'], direction === 'inbound' ? 1 : 0]
      );
    }
    const focusFilterExpression: ExpressionSpecification = ['all', ...focusFilterClauses];

    const boundsOfLoadedFocus = (): LngLatBounds | undefined => {
      const features = map.querySourceFeatures(SOURCE_ID, {
        sourceLayer: PMTILES_SOURCE_LAYER,
        filter: focusFilterExpression,
      });
      if (!features.length) return undefined;

      const bounds = new LngLatBounds();
      for (const feature of features) {
        if (feature.geometry.type !== 'LineString') continue;
        for (const position of feature.geometry.coordinates) {
          const [longitude, latitude] = position;
          bounds.extend([longitude, latitude]);
        }
      }
      return bounds.isEmpty() ? undefined : bounds;
    };

    let cancelled = false;
    cancelPendingFlightRef.current = () => {
      cancelled = true;
    };

    // A single segment is often just one short block -- a much tighter maxZoom than a whole
    // route so the dialog map actually reads at street level instead of stopping at the same
    // zoom a multi-mile route would.
    const fitFocus = (bounds: LngLatBounds) =>
      map.fitBounds(bounds, { padding: 48, duration: 800, maxZoom: segmentStops ? 18 : 15 });

    // A segment in a dense area is thinned out of the tiles below about zoom 12, so the network
    // view can't find it. Jump to its stops instead, where its tiles are complete, and fit the
    // segment itself once they're in.
    const jumpToSegmentStops = async () => {
      const archive = stopsKey ? protocol.get(stopsKey) : undefined;
      if (!segmentStops || !routeIds || !archive) return;
      const stopBounds = await findStopBounds(archive, routeIds, {
        stopNames: [segmentStops.from, segmentStops.to],
        fallbackStopIds: routeStopIds,
      }).catch(() => undefined);
      if (cancelled || !stopBounds) return;
      map.once('idle', () => {
        const bounds = cancelled ? undefined : boundsOfLoadedFocus();
        if (bounds) fitFocus(bounds);
      });
      map.fitBounds(stopBounds, { padding: 48, duration: 0, maxZoom: 16 });
    };

    // Without the stops archive, or for a route not in it, fit what the map has loaded. Tiles for
    // the focus may not be loaded yet if the user (or, on first mount in segment-focus mode, the
    // default view) was somewhere else, so jump (no animation) out to the whole network -- every
    // route has some geometry there -- and try again once those tiles are in. A segment still
    // missing then is thinned out at that zoom, so look it up by its stops.
    const attempt = (isRetry: boolean) => {
      if (cancelled) return;
      const bounds = boundsOfLoadedFocus();
      if (bounds) {
        fitFocus(bounds);
      } else if (!isRetry) {
        const view = networkView(map);
        if (!view) return;
        map.once('idle', () => attempt(true));
        map.jumpTo(view);
      } else {
        void jumpToSegmentStops();
      }
    };
    // A whole route fits its stops: the loaded tiles hold only what's near the current view, and
    // below zoom 12 only some of each route's segments.
    const registeredArchive = stopsKey ? protocol.get(stopsKey) : undefined;
    if (segmentStops || !registeredArchive || !routeIds) {
      attempt(false);
      return;
    }
    void findStopBounds(registeredArchive, routeIds, { fallbackStopIds: routeStopIds })
      .catch(() => undefined)
      .then((bounds) => {
        if (cancelled) return;
        if (bounds) fitFocus(bounds);
        else attempt(false);
      });
  }, [routeFilterClause, routeIds, routeStopIds, segmentStops, direction, stopsKey]);

  // The home button. With nothing selected that's just the network overview, and a route fits its
  // stops from anywhere. A segment, or a route without the stops archive, can't be fitted straight
  // from where the user is: zoomed in, only the tiles on screen are loaded, so the bounds would
  // come out as the part of it already in view. Ease out to the whole network first and fit once
  // its tiles are in. Cancelled like any pending flight, so changing the focus mid-way wins.
  const resetView = () => {
    const map = mapRef.current?.getMap();
    const view = map && networkView(map);
    if (!map || !view || !routeFilterClause || (stopsKey && !segmentStops)) {
      runFocusFlight();
      return;
    }
    cancelPendingFlightRef.current();
    let cancelled = false;
    cancelPendingFlightRef.current = () => {
      cancelled = true;
    };
    map.once('idle', () => {
      if (!cancelled) runFocusFlight();
    });
    map.easeTo({ ...view, duration: 400 });
  };

  // What the effect below reacts to. For an ordinary route selection that's just the route id
  // -- direction is a display toggle there, not part of what to fly to. In segment-focus mode
  // direction and the stop names are folded in too, since together with the route they pin
  // down one exact line rather than a whole route's worth of them. Keeping this a plain route
  // id in the ordinary case (rather than always including direction) matters: it means
  // toggling direction on the full map never re-triggers a fly-to, preserving today's
  // "direction is just a filter, not a fly-to" feel. Either flies again once the stops archive
  // arrives, which a route is fitted to and a segment the network view can't find is found by.
  const focusKey = segmentStops
    ? `${routeFilter ?? ''}|${direction}|${segmentStops.from}|${segmentStops.to}|${Boolean(stopsKey)}`
    : routeFilter && `${routeFilter}|${Boolean(stopsKey)}`;

  // Re-runs the fly-to on every focus change, and back out to the network overview when the
  // filter is cleared. Skipped on mount for an ordinary route selection: the map's own onLoad
  // below flies to a route that's already selected on mount, and firing here too would race it.
  // Segment-focus mode flies in on mount too (backstopped by onLoad, in case the map isn't
  // attached yet at this point).
  useEffect(() => {
    const skippingInitialRender = isFirstRender.current && !segmentStops;
    isFirstRender.current = false;
    if (skippingInitialRender) return undefined;

    runFocusFlight();
    return () => cancelPendingFlightRef.current();
    // runFocusFlight is recreated only when focusKey's own inputs (routeFilter, direction,
    // segmentStops, the stops archive) change, so it's redundant here -- focusKey is the one
    // true dependency.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [focusKey]);

  return (
    <Map
      ref={mapRef}
      initialViewState={BOSTON_CENTER}
      maxBounds={MAP_MAX_BOUNDS}
      cooperativeGestures={cooperativeGestures}
      mapStyle={isDark ? DARK_BASEMAP_STYLE : BASEMAP_STYLE}
      style={{ width: '100%', height: '100%' }}
      // react-map-gl skips any not yet in the style, so the stop hitboxes can be listed before
      // the stops archive has loaded.
      interactiveLayerIds={INTERACTIVE_LAYER_IDS}
      cursor={hovered ? 'pointer' : 'grab'}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setHovered(undefined)}
      // Backstops the focus effect above for the case it ran before react-map-gl had
      // attached the underlying maplibre-gl instance to the ref (runFocusFlight's own `!map`
      // guard makes that a silent no-op there). Most relevant to segment-focus mode, whose
      // dialog mounts with its focus already fixed and so gets no later focusKey change to
      // retry on. On the ordinary route page it flies to a route selected via the URL (e.g. from
      // the leaderboard), or just re-eases to the default view nothing has moved from yet.
      onLoad={(event) => {
        addArrowImage(event.target);
        setArrowImageReady(true);
        limitZoomOut(event.target);
        setZoom(event.target.getZoom());
        const map = event.target;
        const checkSegmentLayers = () => {
          if (!map.getLayer(ROUTE_LAYER_IDS.casing)) return;
          setSegmentLayersAdded(true);
          map.off('styledata', checkSegmentLayers);
        };
        map.on('styledata', checkSegmentLayers);
        checkSegmentLayers();
        runFocusFlight();
      }}
      onResize={(event) => limitZoomOut(event.target)}
      onZoomEnd={(event) => setZoom(event.viewState.zoom)}
    >
      <NavigationControl position="top-right" showCompass={false} />
      <ResetViewControl onReset={resetView} />
      {/* Mounted first, and from the start, so its layers sit beneath the archive's and the stops
          can slot under both. Empty until there’s a route to draw here. */}
      <Source id={ROUTE_SOURCE_ID} type="geojson" data={routeLines?.segments ?? EMPTY_ROUTE}>
        {segmentLayers({
          ids: ROUTE_LAYER_IDS,
          zooms: { maxzoom: routeLines?.belowZoom ?? 0 },
          filter,
          hitboxFilter,
          hoveredFilter,
          dimmed: hovered?.kind === 'segment',
          haloBeforeId: stopsUrl ? BUS_STOPS_LAYER_ID : ROUTE_LAYER_IDS.casing,
          lineColor,
        })}
      </Source>
      <Source id={SOURCE_ID} type="vector" url={`pmtiles://${pmtilesUrl}`}>
        {segmentLayers({
          ids: ARCHIVE_LAYER_IDS,
          sourceLayer: PMTILES_SOURCE_LAYER,
          zooms: { minzoom: routeLines?.belowZoom ?? 0 },
          filter,
          hitboxFilter,
          hoveredFilter,
          dimmed: hovered?.kind === 'segment',
          haloBeforeId: stopsUrl ? BUS_STOPS_LAYER_ID : ROUTE_LAYER_IDS.casing,
          lineColor,
          // Direction of travel, only once a route is picked: unfiltered, many routes share each
          // street and one route's inbound can run against another's, so arrows there would be
          // noise. Mounts after the image (see arrowImageReady), so beforeId keeps it just above
          // the lines rather than on top of the stops.
          extra: arrowImageReady && Boolean(routeFilterClause) && (
            <Layer
              key={ARROWS_LAYER_ID}
              id={ARROWS_LAYER_ID}
              type="symbol"
              source-layer={PMTILES_SOURCE_LAYER}
              filter={filter}
              minzoom={ARROWS_MIN_ZOOM}
              beforeId={HITBOX_LAYER_ID}
              layout={{
                'symbol-placement': 'line',
                'symbol-spacing': 80,
                'icon-image': ARROW_IMAGE_ID,
                'icon-size': arrowSize,
                'icon-rotation-alignment': 'map',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              }}
            />
          ),
        })}
      </Source>

      {/* How long buses stood at each stop, as dots on the line: the segments' running speeds
          leave that time out. Added without a beforeId, so above the segments and their arrows. */}
      {dwellsUrl && (
        <Source id={DWELLS_SOURCE_ID} type="vector" url={`pmtiles://${dwellsUrl}`}>
          <Layer
            id={DWELLS_LAYER_ID}
            type="circle"
            source-layer={DWELLS_SOURCE_LAYER}
            minzoom={DWELL_DOTS_MINIMUM_ZOOM}
            filter={dwellFilter}
            // Longest on top, so a short dwell never hides a long one where routes share a stop.
            layout={{ 'circle-sort-key': ['get', 'median_dwell_seconds'] }}
            paint={{
              'circle-color': DWELL_COLOR,
              'circle-opacity': 0.85,
              'circle-radius': dwellRadius,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1,
            }}
          />
          <Layer
            id={DWELLS_HITBOX_LAYER_ID}
            type="circle"
            source-layer={DWELLS_SOURCE_LAYER}
            minzoom={DWELL_DOTS_MINIMUM_ZOOM}
            filter={dwellFilter}
            paint={{ 'circle-opacity': 0, 'circle-radius': dwellHitRadius }}
          />
          {hovered?.kind === 'dwell' && (
            <Layer
              id="bus-dwells-hovered"
              type="circle"
              source-layer={DWELLS_SOURCE_LAYER}
              minzoom={DWELL_DOTS_MINIMUM_ZOOM}
              filter={['all', dwellFilter, ['==', ['get', 'stop_id'], hovered.properties.stop_id]]}
              paint={{
                'circle-color': DWELL_COLOR,
                'circle-radius': dwellRadius,
                'circle-stroke-color': HOVER_HALO_COLOR,
                'circle-stroke-width': 3,
              }}
            />
          )}
        </Source>
      )}

      {/* Mounted once the lowest casing exists to slot beneath: a layer added without a beforeId
          would land on top. Stations sit above bus stops, both below every segment layer. */}
      {stopsUrl && (
        <Source id={STOPS_SOURCE_ID} type="vector" url={stopsUrl}>
          <Layer
            id={STATIONS_LAYER_ID}
            type="circle"
            source-layer={STATIONS_SOURCE_LAYER}
            beforeId={ROUTE_LAYER_IDS.casing}
            paint={{
              'circle-color': stationColor(),
              'circle-radius': stationRadius,
              'circle-stroke-color': stationStrokeColor,
              'circle-stroke-width': 1.5,
            }}
          />
          <Layer
            id={BUS_STOPS_LAYER_ID}
            type="circle"
            source-layer={BUS_STOPS_SOURCE_LAYER}
            beforeId={STATIONS_LAYER_ID}
            // Spread rather than passed as `filter={busStopsFilter}`: react-map-gl forwards an
            // explicit `filter: undefined` to maplibre, which rejects the whole layer over it.
            {...(busStopsFilter && { filter: busStopsFilter })}
            paint={{
              'circle-color': '#ffffff',
              'circle-radius': busStopRadius,
              'circle-stroke-color': '#78716c',
              'circle-stroke-width': 1,
            }}
          />
          {/* Invisible, and added without a beforeId so they sit on top -- harmless at zero
              opacity. */}
          <Layer
            id={STATION_HITBOX_LAYER_ID}
            type="circle"
            source-layer={STATIONS_SOURCE_LAYER}
            paint={{ 'circle-opacity': 0, 'circle-radius': stationHitRadius }}
          />
          <Layer
            id={BUS_STOP_HITBOX_LAYER_ID}
            type="circle"
            source-layer={BUS_STOPS_SOURCE_LAYER}
            {...(busStopsFilter && { filter: busStopsFilter })}
            paint={{ 'circle-opacity': 0, 'circle-radius': busStopHitRadius }}
          />
          {/* Mounted on hover, so it lands on top of everything, segments included. */}
          {hoveredStopId && (
            <Layer
              id="bus-speed-hovered-stop"
              type="circle"
              source-layer={
                hovered?.kind === 'station' ? STATIONS_SOURCE_LAYER : BUS_STOPS_SOURCE_LAYER
              }
              filter={['==', ['get', 'stop_id'], hoveredStopId]}
              paint={{
                'circle-color': hovered?.kind === 'station' ? stationColor() : '#ffffff',
                'circle-radius':
                  hovered?.kind === 'station' ? hoveredStationRadius : hoveredBusStopRadius,
                'circle-stroke-color': HOVER_HALO_COLOR,
                'circle-stroke-width': 3,
              }}
            />
          )}
        </Source>
      )}

      {hovered && (
        <Popup
          longitude={hovered.longitude}
          latitude={hovered.latitude}
          closeButton={false}
          closeOnClick={false}
          maxWidth="280px"
          // Always to the right of the cursor rather than letting MapLibre auto-flip the anchor
          // near viewport edges -- that default placed the box right over the cursor (and the
          // segment it's describing) more often than not. Only up or down varies.
          anchor={hovered.anchor}
          offset={16}
        >
          {hovered.kind === 'station' && <StationPopupContent station={hovered.properties} />}
          {(hovered.kind === 'busStop' || hovered.kind === 'dwell') && (
            <BusStopPopupContent
              busStop={hovered.properties}
              dwells={hovered.dwells}
              period={period}
            />
          )}
          {hovered.kind === 'segment' && (
            <SegmentPopupContent
              segments={hovered.segments}
              period={period}
              measure={speedMeasure}
              colorBy={colorBy}
              dwells={hovered.dwells}
            />
          )}
        </Popup>
      )}
    </Map>
  );
};
