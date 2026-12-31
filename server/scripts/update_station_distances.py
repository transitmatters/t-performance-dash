"""Distances along the track between stations on each rapid transit line, from the MBTA's own measurements.

The MBTA publishes the distance from each stop to the next, measured separately for each direction:
the two directions' platforms can sit across an intersection or a junction apart, so the trip from A
to B can be a different length from B to A. A trip between stations further apart is the sum of the
stops between, found as the shortest path over that line and direction's stops.

Writes common/constants/station_distances.json as {line: {from station: {to station: miles}}}, with
from before to in the direction of travel. Keyed by line, as Haymarket to North Station is on the
Orange and Green Lines at different lengths. Within a line, a pair can only be travelled one way round,
so the order of the stations picks the direction.

Rerun when the MBTA changes a line's stations or track, from the repo root:
    cd server && uv run python scripts/update_station_distances.py
"""

import json
from collections import defaultdict
from pathlib import Path

import requests

SOURCE_URL = (
    "https://services1.arcgis.com/ceiitspzDAHrdGO1/arcgis/rest/services/MBTA_Rapid_Transit_Stop_Distances"
    "/FeatureServer/0/query?outFields=*&where=1%3D1&f=geojson"
)
OUTPUT_PATH = Path(__file__).resolve().parent.parent.parent / "common" / "constants" / "station_distances.json"

# Route patterns can stop at different platforms of a station: Park Street's Green Line berths, or
# JFK/UMass's Ashmont and Braintree sides. A station pair then gets the mean of its patterns'
# distances, which differ by up to 10%; any further apart is likely an error in the source.
PATTERN_SPREAD_LIMIT = 0.15

Graph = dict[str, dict[str, float]]


def line_of(route_id: str) -> str:
    """The dashboard's line for a GTFS route: the Green Line's branches are one line."""
    return "Green" if route_id.startswith("Green") else route_id


def track_graphs(features: list[dict]) -> dict[tuple[str, int], Graph]:
    """Each (line, direction_id)'s stations, joined to the next station along the track by its distance."""
    measured: dict[tuple[str, int], dict[tuple[str, str], set[float]]] = defaultdict(lambda: defaultdict(set))
    for feature in features:
        row = feature["properties"]
        start, end = row["from_station_id"], row["to_station_id"]
        if start != end:
            measured[(line_of(row["route_id"]), row["direction_id"])][(start, end)].add(row["from_to_miles"])

    graphs: dict[tuple[str, int], Graph] = {}
    for key, pairs in measured.items():
        graph: Graph = defaultdict(dict)
        for (start, end), miles in pairs.items():
            if max(miles) > min(miles) * (1 + PATTERN_SPREAD_LIMIT):
                raise ValueError(f"{start} to {end} measures {sorted(miles)} miles on different patterns")
            graph[start][end] = sum(miles) / len(miles)
            graph[end]
        graphs[key] = dict(graph)
    return graphs


def all_pairs(graph: Graph) -> Graph:
    """Shortest distance from each station to every station after it, by Floyd-Warshall."""
    distances: Graph = {start: dict(ends) for start, ends in graph.items()}
    stations = list(graph)
    for via in stations:
        for start in stations:
            to_via = distances[start].get(via)
            if to_via is None:
                continue
            for end, onward in distances[via].items():
                if end != start and to_via + onward < distances[start].get(end, float("inf")):
                    distances[start][end] = to_via + onward
    return distances


def station_distances(features: list[dict]) -> dict[str, Graph]:
    """{line: {from station: {to station: miles}}} over both directions of each line."""
    by_line: dict[str, Graph] = defaultdict(lambda: defaultdict(dict))
    for (line, _direction), graph in sorted(track_graphs(features).items()):
        for start, ends in all_pairs(graph).items():
            for end, miles in ends.items():
                if end in by_line[line][start]:
                    raise ValueError(f"{line}: {start} to {end} runs both ways round")
                by_line[line][start][end] = round(miles, 4)
    return {
        line: {start: dict(sorted(ends.items())) for start, ends in sorted(starts.items()) if ends}
        for line, starts in sorted(by_line.items())
    }


if __name__ == "__main__":
    response = requests.get(SOURCE_URL, timeout=60)
    response.raise_for_status()
    distances = station_distances(response.json()["features"])
    with open(OUTPUT_PATH, "w") as f:
        json.dump(distances, f, indent=2)
        f.write("\n")
    print(f"Wrote {sum(len(ends) for line in distances.values() for ends in line.values())} distances to {OUTPUT_PATH}")
