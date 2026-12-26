"""Cut the MBTA's rapid transit shapes into station-to-station segments for the speed map.

Writes two files from the same canonical route patterns:

- common/constants/rapid_transit_segments.json: each line's adjacent station pairs by GTFS direction_id.
  The speed map API times trips over exactly these pairs. Copied into the Lambda with the other constants.
- public/speedmap/rapid_transit_segments.geojson: each pair's track, drawn in the direction of travel,
  and a point per station. Only the map reads it, so it's served as a static file rather than bundled.

Rerun when the MBTA changes a line's stations or track, from the repo root:
    cd server && uv run python scripts/generate_speedmap_segments.py
"""

import json
import math
import os
from pathlib import Path

import requests

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SEGMENTS_PATH = REPO_ROOT / "common" / "constants" / "rapid_transit_segments.json"
GEOJSON_PATH = REPO_ROOT / "public" / "speedmap" / "rapid_transit_segments.geojson"
STATIONS_PATH = REPO_ROOT / "common" / "constants" / "stations.json"

ROUTES = {
    "Red": "Red",
    "Orange": "Orange",
    "Blue": "Blue",
    "Green-B": "Green",
    "Green-C": "Green",
    "Green-D": "Green",
    "Green-E": "Green",
    "Mattapan": "Mattapan",
}

# About a metre, which is finer than the map ever draws.
COORDINATE_PRECISION = 5

# Longitude degrees are this much shorter than latitude degrees at Boston, so distances on the
# scaled plane come out right without a real projection.
LON_SCALE = math.cos(math.radians(42.35))


def decode_polyline(encoded: str) -> list[tuple[float, float]]:
    """Decode a Google encoded polyline into (lon, lat) pairs."""
    coordinates = []
    index = lat = lon = 0
    while index < len(encoded):
        deltas = []
        for _ in range(2):
            shift = result = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            deltas.append(~(result >> 1) if result & 1 else result >> 1)
        lat += deltas[0]
        lon += deltas[1]
        coordinates.append((lon / 1e5, lat / 1e5))
    return coordinates


def _plane(point: tuple[float, float]) -> tuple[float, float]:
    return point[0] * LON_SCALE, point[1]


def project(shape: list[tuple[float, float]], point: tuple[float, float], start: float) -> float:
    """Where `point` falls along `shape`, as a vertex index plus a fraction, at or after `start`.

    Searching only forward from the previous station keeps a line that doubles back near itself
    (the Green Line's loops downtown) from cutting a segment backwards.
    """
    px, py = _plane(point)
    best_position, best_distance = start, math.inf
    for i in range(int(start), len(shape) - 1):
        ax, ay = _plane(shape[i])
        bx, by = _plane(shape[i + 1])
        dx, dy = bx - ax, by - ay
        length_squared = dx * dx + dy * dy
        t = 0.0 if length_squared == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length_squared))
        position = i + t
        if position < start:
            continue
        distance = math.hypot(ax + t * dx - px, ay + t * dy - py)
        if distance < best_distance:
            best_position, best_distance = position, distance
    return best_position


def point_at(shape: list[tuple[float, float]], position: float) -> tuple[float, float]:
    i = min(int(position), len(shape) - 2)
    t = position - i
    (ax, ay), (bx, by) = shape[i], shape[i + 1]
    return ax + t * (bx - ax), ay + t * (by - ay)


def cut(shape: list[tuple[float, float]], start: float, end: float) -> list[tuple[float, float]]:
    """The stretch of `shape` between two positions from `project`."""
    vertices = [shape[i] for i in range(math.floor(start) + 1, math.ceil(end))]
    return [point_at(shape, start), *vertices, point_at(shape, end)]


def rounded(coordinates: list[tuple[float, float]]) -> list[list[float]]:
    points = [[round(lon, COORDINATE_PRECISION), round(lat, COORDINATE_PRECISION)] for lon, lat in coordinates]
    # Rounding can leave neighbouring vertices on top of each other.
    return [point for i, point in enumerate(points) if i == 0 or point != points[i - 1]]


def fetch_patterns(route_id: str) -> dict:
    headers = {"x-api-key": os.environ["MBTA_V3_API_KEY"]} if os.environ.get("MBTA_V3_API_KEY") else {}
    response = requests.get(
        "https://api-v3.mbta.com/route_patterns",
        params={
            "filter[route]": route_id,
            "filter[canonical]": "true",
            "include": "representative_trip.shape,representative_trip.stops",
        },
        headers=headers,
        timeout=30,
    )
    response.raise_for_status()
    return response.json()


def known_stations() -> dict[str, set[str]]:
    with open(STATIONS_PATH) as f:
        stations = json.load(f)
    return {line: {station["station"] for station in data["stations"]} for line, data in stations.items()}


def generate():
    stations_by_line = known_stations()
    pairs: dict[str, list[dict]] = {line: [] for line in dict.fromkeys(ROUTES.values())}
    seen_pairs: set[tuple[str, int, str, str]] = set()
    segment_features = []
    station_points: dict[str, dict] = {}

    for route_id, line in ROUTES.items():
        body = fetch_patterns(route_id)
        included = {(item["type"], item["id"]): item for item in body["included"]}
        for pattern in body["data"]:
            direction_id = pattern["attributes"]["direction_id"]
            trip = included[("trip", pattern["relationships"]["representative_trip"]["data"]["id"])]
            shape_id = trip["relationships"]["shape"]["data"]["id"]
            shape = decode_polyline(included[("shape", shape_id)]["attributes"]["polyline"])

            stops = []
            for ref in trip["relationships"]["stops"]["data"]:
                stop = included[("stop", ref["id"])]
                parent = stop["relationships"]["parent_station"]["data"]
                station_id = parent["id"] if parent else stop["id"]
                if station_id not in stations_by_line[line]:
                    print(f"Skipping {station_id} on {route_id}: not in stations.json")
                    continue
                stops.append((station_id, (stop["attributes"]["longitude"], stop["attributes"]["latitude"])))

            position = 0.0
            positions = []
            for station_id, coordinates in stops:
                position = project(shape, coordinates, position)
                positions.append((station_id, position))
                station_points.setdefault(station_id, {"lines": set(), "coordinates": point_at(shape, position)})
                station_points[station_id]["lines"].add(line)

            for (from_station, start), (to_station, end) in zip(positions, positions[1:]):
                key = (line, direction_id, from_station, to_station)
                if key in seen_pairs:
                    continue
                seen_pairs.add(key)
                pair = {"from_station": from_station, "to_station": to_station, "direction_id": direction_id}
                pairs[line].append(pair)
                segment_features.append(
                    {
                        "type": "Feature",
                        "properties": {"kind": "segment", "line": line, **pair},
                        "geometry": {"type": "LineString", "coordinates": rounded(cut(shape, start, end))},
                    }
                )

    station_features = [
        {
            "type": "Feature",
            "properties": {"kind": "station", "station": station_id, "lines": ",".join(sorted(point["lines"]))},
            "geometry": {"type": "Point", "coordinates": rounded([point["coordinates"]])[0]},
        }
        for station_id, point in sorted(station_points.items())
    ]

    SEGMENTS_PATH.write_text(json.dumps(pairs, indent=2) + "\n")
    GEOJSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    GEOJSON_PATH.write_text(
        json.dumps(
            {"type": "FeatureCollection", "features": segment_features + station_features}, separators=(",", ":")
        )
        + "\n"
    )
    for line, line_pairs in pairs.items():
        print(f"{line}: {len(line_pairs)} segments")


if __name__ == "__main__":
    generate()
