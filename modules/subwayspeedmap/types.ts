import type { RetryableQuery } from '../../common/api/utils/retryableQuery';
import type { Schemas } from '../../common/types/apiSchemas';
import type { RapidTransitLineShort } from '../../common/types/stations';

export type SpeedMapDay = Schemas['SpeedMapResponse'];

/** A segment's direction (GTFS direction_id) and stations, which name it across days. */
export type SegmentKey = `${number}|${string}|${string}`;

/** A segment's pooled trips over the days and hours on screen. */
export interface SegmentSpeed {
  key: SegmentKey;
  fromStation: string;
  toStation: string;
  directionId: number;
  trips: number;
  medianSeconds: number;
  distanceMiles?: number;
  /** From the median running time. Unset without a distance. */
  mph?: number;
  /** The middle half of trips: the speed of the 75th-percentile time to the 25th's. */
  slowMph?: number;
  fastMph?: number;
}

/** Track between two adjacent stations, drawn in the direction of travel. */
export interface SegmentFeature {
  type: 'Feature';
  properties: {
    kind: 'segment';
    line: RapidTransitLineShort;
    from_station: string;
    to_station: string;
    direction_id: number;
  };
  geometry: { type: 'LineString'; coordinates: [number, number][] };
}

export interface StationFeature {
  type: 'Feature';
  properties: {
    kind: 'station';
    station: string;
    /** Comma-joined line names, as "Green,Red". */
    lines: string;
  };
  geometry: { type: 'Point'; coordinates: [number, number] };
}

/** public/speedmap/rapid_transit_segments.geojson, from server/scripts/generate_speedmap_segments.py. */
export interface SpeedMapGeometry {
  type: 'FeatureCollection';
  features: (SegmentFeature | StationFeature)[];
}

/** What the map has to draw, once the track and every day on screen have loaded. */
export type SpeedMapState =
  | { status: 'pending' }
  | { status: 'error'; query: RetryableQuery }
  | { status: 'ready'; geometry: SpeedMapGeometry; speeds: Map<SegmentKey, SegmentSpeed> };
