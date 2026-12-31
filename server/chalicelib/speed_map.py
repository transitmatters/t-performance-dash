"""Running times between each pair of adjacent stations on a rapid transit line, for the speed map.

One service day per request, with every trip's time rather than a summary: the map pools a week's
days into one median, which per-day medians can't give. Each day is then cached on its own, and a
week's request is never one Lambda reading a thousand files against its timeout.
"""

import json
from datetime import date, datetime, time
from functools import lru_cache

from pandas.tseries.holiday import USFederalHolidayCalendar

from chalicelib import date_utils, s3
from chalicelib.constants import EVENT_ARRIVAL, EVENT_DEPARTURE
from chalicelib.route_manifest import CONSTANTS_DIR


@lru_cache(maxsize=1)
def _segments_by_line() -> dict[str, list[dict]]:
    """Adjacent station pairs by line, from scripts/generate_speedmap_segments.py."""
    with open(CONSTANTS_DIR / "rapid_transit_segments.json") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def _stations_json() -> dict:
    with open(CONSTANTS_DIR / "stations.json") as f:
        return json.load(f)


def lines() -> list[str]:
    return list(_segments_by_line())


def _station_by_stop(line: str) -> dict[str, str]:
    return {
        stop_id: station["station"]
        for station in _stations_json()[line]["stations"]
        for stop_ids in station["stops"].values()
        for stop_id in stop_ids
    }


def day_type(day: date) -> str:
    """`business_day`, or `weekend_or_holiday` as the bus speed map's day types have it."""
    if day.weekday() >= 5 or len(USFederalHolidayCalendar().holidays(start=day, end=day)) > 0:
        return "weekend_or_holiday"
    return "business_day"


def _seconds_into_service_day(moment: datetime, service_date: date) -> int:
    """Seconds since midnight starting the service day, past 86400 for trips after midnight."""
    midnight = datetime.combine(service_date, time(0), date_utils.EASTERN_TIME)
    return int((moment - midnight).total_seconds())


def speed_map(day: date, line: str) -> dict:
    """Every trip's departure and running time over each adjacent station pair on `line` on `day`.

    A trip's time over a pair runs from its departure at the first station to its arrival at the
    next, as the travel times endpoint has it, so time standing at stations is left out.

    Args:
        day: The service date.
        line: A line in rapid_transit_segments.json: Red, Orange, Blue, Green or Mattapan.

    Returns:
        dict: The line and date, the day's type, and per segment its departure times (seconds into
        the service day) and running times (seconds), in departure order.
    """
    station_by_stop = _station_by_stop(line)
    events = s3.download_events(
        day, day, list(station_by_stop), single_day=True, event_types=EVENT_DEPARTURE + EVENT_ARRIVAL
    )

    # A train can be recorded leaving or arriving twice; the first time counts, as in s3_historical.
    departures: dict[tuple[str, str], datetime] = {}
    arrivals: dict[tuple[str, str], datetime] = {}
    trip_directions: dict[str, int] = {}
    for event in events:
        station = station_by_stop.get(event.get("stop_id", ""))
        trip_id = event["trip_id"]
        if station is None or trip_id == "":
            continue
        trip_directions.setdefault(trip_id, int(event["direction_id"]))
        times = departures if event["event_type"] in EVENT_DEPARTURE else arrivals
        times.setdefault((trip_id, station), date_utils.parse_event_date(event["event_time"]))

    departures_by_station: dict[str, list[tuple[str, datetime]]] = {}
    for (trip_id, station), departed in departures.items():
        departures_by_station.setdefault(station, []).append((trip_id, departed))

    segments = []
    for pair in _segments_by_line()[line]:
        trips = []
        for trip_id, departed in departures_by_station.get(pair["from_station"], []):
            if trip_directions[trip_id] != pair["direction_id"]:
                continue
            arrived = arrivals.get((trip_id, pair["to_station"]))
            if arrived is None:
                continue
            running_time = (arrived - departed).total_seconds()
            if running_time > 0:
                trips.append((_seconds_into_service_day(departed, day), int(running_time)))
        trips.sort()
        segments.append(
            {
                **pair,
                "departures": [departed for departed, _ in trips],
                "travel_times": [running_time for _, running_time in trips],
            }
        )

    return {"line": line, "date": day.isoformat(), "day_type": day_type(day), "segments": segments}
