import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import Map, { Layer, NavigationControl, Popup, Source } from 'react-map-gl/maplibre';
import type { MapLayerMouseEvent, MapRef } from 'react-map-gl/maplibre';
import type { DataDrivenPropertyValueSpecification, ExpressionSpecification } from 'maplibre-gl';
import { useThemeStore } from '../../../common/state/themeStore';
import type { RapidTransitLineShort } from '../../../common/types/stations';
import { NO_SPEED_COLOR } from '../../busspeedmap/constants';
import {
  addArrowImage,
  ARROW_IMAGE_ID,
  arrowSize,
  BASEMAP_STYLE,
  DARK_BASEMAP_STYLE,
} from '../../busspeedmap/map/mapSetup';
import { ResetViewControl } from '../../busspeedmap/map/ResetViewControl';
import { SUBWAY_BOUNDS, SUBWAY_SPEED_COLOR_STOPS } from '../constants';
import type { SegmentKey, SegmentSpeed, SpeedMapGeometry } from '../types';
import { boundsOf, lineSegments, lineStations, segmentKey, stationName } from '../utils';
import { SegmentPopupContent } from './SegmentPopupContent';

interface SubwaySpeedMapViewProps {
  line: RapidTransitLineShort;
  /** The line's own color, ringing its stations. */
  stationColor: string;
  geometry: SpeedMapGeometry;
  /** GTFS direction_id. */
  directionId: number;
  speeds: Map<SegmentKey, SegmentSpeed>;
}

type Hovered =
  | { kind: 'segment'; key: SegmentKey; longitude: number; latitude: number }
  | { kind: 'station'; station: string; longitude: number; latitude: number };

const SEGMENTS_SOURCE_ID = 'subway-speed-segments';
const STATIONS_SOURCE_ID = 'subway-speed-stations';
const CASING_LAYER_ID = 'subway-speed-casing';
const LINES_LAYER_ID = 'subway-speed-lines';
const HOVERED_LAYER_ID = 'subway-speed-hovered';
const ARROWS_LAYER_ID = 'subway-speed-arrows';
const HITBOX_LAYER_ID = 'subway-speed-hitbox';
const STATIONS_LAYER_ID = 'subway-speed-stations';
const STATION_HITBOX_LAYER_ID = 'subway-speed-station-hitbox';
const INTERACTIVE_LAYER_IDS = [STATION_HITBOX_LAYER_ID, HITBOX_LAYER_ID];

/** Speeds drop from a line's features where there are too few trips, so `has` tells them apart. */
const lineColor: DataDrivenPropertyValueSpecification<string> = [
  'case',
  ['has', 'mph'],
  ['interpolate', ['linear'], ['get', 'mph'], ...SUBWAY_SPEED_COLOR_STOPS.flat()],
  NO_SPEED_COLOR,
];

const zoomWidth = (atLow: number, atHigh: number): DataDrivenPropertyValueSpecification<number> => [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  atLow,
  16,
  atHigh,
];

/** Arrows from zoom 12, a level before the bus map's, as stations sit much further apart. */
const ARROWS_MIN_ZOOM = 12;

const FIT_PADDING = 40;

export const SubwaySpeedMapView = ({
  line,
  stationColor,
  geometry,
  directionId,
  speeds,
}: SubwaySpeedMapViewProps) => {
  const mapRef = useRef<MapRef>(null);
  const isDark = useThemeStore((state) => state.theme === 'dark');
  const [hovered, setHovered] = useState<Hovered>();
  const [arrowImageReady, setArrowImageReady] = useState(false);

  const segments = useMemo(
    () => lineSegments(geometry, line, directionId),
    [geometry, line, directionId]
  );
  const stations = useMemo(() => lineStations(geometry, line), [geometry, line]);
  const bounds = useMemo(() => boundsOf(segments) ?? SUBWAY_BOUNDS, [segments]);

  const segmentData = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: segments.map((feature) => {
        const { from_station: from, to_station: to, direction_id: dir } = feature.properties;
        const key = segmentKey(dir, from, to);
        const mph = speeds.get(key)?.mph;
        return {
          ...feature,
          properties: { ...feature.properties, key, ...(mph !== undefined && { mph }) },
        };
      }),
    }),
    [segments, speeds]
  );
  const stationData = useMemo(
    () => ({ type: 'FeatureCollection' as const, features: stations }),
    [stations]
  );

  const hoveredFilter: ExpressionSpecification =
    hovered?.kind === 'segment' ? ['==', ['get', 'key'], hovered.key] : ['boolean', false];

  const fitLine = (duration = 0) =>
    mapRef.current?.getMap().fitBounds(bounds, { padding: FIT_PADDING, duration });

  // Switching lines keeps this map, so fit the new line here: onLoad fits only the first one. Not
  // on a change of direction, whose segments run along the same track.
  const fittedLine = useRef(line);
  useEffect(() => {
    if (fittedLine.current === line) return;
    fittedLine.current = line;
    mapRef.current?.getMap().fitBounds(bounds, { padding: FIT_PADDING, duration: 0 });
  }, [line, bounds]);

  const onMouseMove = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    const properties: unknown = feature?.properties;
    const position = { longitude: event.lngLat.lng, latitude: event.lngLat.lat };
    if (feature?.layer.id === STATION_HITBOX_LAYER_ID && hasString(properties, 'station')) {
      setHovered({ kind: 'station', station: properties.station, ...position });
    } else if (feature?.layer.id === HITBOX_LAYER_ID && hasString(properties, 'key')) {
      const key = parseSegmentKey(properties.key);
      setHovered(key ? { kind: 'segment', key, ...position } : undefined);
    } else {
      setHovered(undefined);
    }
  };

  // Looked up as drawn now: after a change of line or direction, `hovered` can name one that's gone,
  // as a tap on a phone is never followed by a mouseleave.
  const hoveredStation =
    hovered?.kind === 'station'
      ? stations.find(({ properties }) => properties.station === hovered.station)
      : undefined;
  const hoveredSegment =
    hovered?.kind === 'segment'
      ? segmentData.features.find(({ properties }) => properties.key === hovered.key)
      : undefined;

  return (
    <Map
      ref={mapRef}
      initialViewState={{ bounds, fitBoundsOptions: { padding: FIT_PADDING } }}
      mapStyle={isDark ? DARK_BASEMAP_STYLE : BASEMAP_STYLE}
      style={{ width: '100%', height: '100%' }}
      interactiveLayerIds={INTERACTIVE_LAYER_IDS}
      cursor={(hoveredStation ?? hoveredSegment) ? 'pointer' : 'grab'}
      onMouseMove={onMouseMove}
      onMouseLeave={() => setHovered(undefined)}
      onLoad={(event) => {
        addArrowImage(event.target);
        setArrowImageReady(true);
        fitLine();
      }}
    >
      <NavigationControl position="top-right" showCompass={false} />
      <ResetViewControl onReset={() => fitLine(600)} />
      <Source id={SEGMENTS_SOURCE_ID} type="geojson" data={segmentData}>
        <Layer
          id={CASING_LAYER_ID}
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{
            'line-color': isDark ? '#0c0a09' : '#ffffff',
            'line-width': zoomWidth(6, 14),
          }}
        />
        <Layer
          id={LINES_LAYER_ID}
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': lineColor, 'line-width': zoomWidth(3.5, 9) }}
        />
        <Layer
          id={HOVERED_LAYER_ID}
          type="line"
          filter={hoveredFilter}
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': lineColor, 'line-width': zoomWidth(6, 13) }}
        />
        {arrowImageReady && (
          <Layer
            id={ARROWS_LAYER_ID}
            type="symbol"
            minzoom={ARROWS_MIN_ZOOM}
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
        )}
        <Layer
          id={HITBOX_LAYER_ID}
          type="line"
          paint={{ 'line-color': '#000000', 'line-opacity': 0, 'line-width': 16 }}
        />
      </Source>
      <Source id={STATIONS_SOURCE_ID} type="geojson" data={stationData}>
        <Layer
          id={STATIONS_LAYER_ID}
          type="circle"
          paint={{
            'circle-color': '#ffffff',
            'circle-radius': zoomWidth(2.5, 6),
            'circle-stroke-color': stationColor,
            'circle-stroke-width': zoomWidth(1.5, 2.5),
          }}
        />
        <Layer
          id={STATION_HITBOX_LAYER_ID}
          type="circle"
          paint={{ 'circle-opacity': 0, 'circle-radius': 10 }}
        />
      </Source>
      {hovered && (hoveredStation ?? hoveredSegment) && (
        <Popup
          longitude={hovered.longitude}
          latitude={hovered.latitude}
          closeButton={false}
          closeOnClick={false}
          offset={12}
          maxWidth="18rem"
        >
          {hoveredStation && (
            <p className="text-sm font-semibold text-stone-900">
              {stationName(line, hoveredStation.properties.station)}
            </p>
          )}
          {hoveredSegment && (
            <SegmentPopupContent
              line={line}
              fromStation={hoveredSegment.properties.from_station}
              toStation={hoveredSegment.properties.to_station}
              speed={speeds.get(hoveredSegment.properties.key)}
            />
          )}
        </Popup>
      )}
    </Map>
  );
};

const hasString = <K extends string>(value: unknown, key: K): value is Record<K, string> =>
  typeof value === 'object' &&
  value !== null &&
  key in value &&
  typeof Reflect.get(value, key) === 'string';

/** A hovered feature's key, back as the typed key it was drawn from. */
const parseSegmentKey = (key: string): SegmentKey | undefined => {
  const [dir, from, to] = key.split('|');
  return dir && from && to ? segmentKey(Number(dir), from, to) : undefined;
};
