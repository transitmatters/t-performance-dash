"""Tests for the rapid transit speed map's per-segment running times."""

from datetime import date

import pytest
from chalice.test import Client

import app as chalice_app
from chalicelib import speed_map

DAY = date(2026, 10, 21)


def _event(event_type, stop_id, event_time, trip_id, direction_id="0"):
    return {
        "service_date": DAY.isoformat(),
        "stop_id": stop_id,
        "route_id": "Red",
        "trip_id": trip_id,
        "direction_id": direction_id,
        "event_type": event_type,
        "event_time": f"{event_time}-04:00",
    }


@pytest.fixture
def events(monkeypatch):
    rows = []
    monkeypatch.setattr(speed_map.s3, "download_events", lambda *args, **kwargs: rows)
    return rows


def _segment(result, from_station, to_station, direction_id=0):
    return next(
        segment
        for segment in result["segments"]
        if (segment["from_station"], segment["to_station"], segment["direction_id"])
        == (from_station, to_station, direction_id)
    )


def test_times_departure_to_next_arrival(events):
    # Alewife (70061) to Davis (southbound platform 70063)
    events += [
        _event("DEP", "70061", "2026-10-21 08:00:00", "t1"),
        _event("ARR", "70063", "2026-10-21 08:02:30", "t1"),
        _event("DEP", "70061", "2026-10-21 07:50:00", "t2"),
        _event("ARR", "70063", "2026-10-21 07:52:00", "t2"),
    ]

    segment = _segment(speed_map.speed_map(DAY, "Red"), "place-alfcl", "place-davis")

    assert segment["departures"] == [7 * 3600 + 50 * 60, 8 * 3600]
    assert segment["travel_times"] == [120, 150]


def test_first_departure_and_arrival_count(events):
    events += [
        _event("DEP", "70061", "2026-10-21 08:00:00", "t1"),
        _event("DEP", "70061", "2026-10-21 08:01:00", "t1"),
        _event("ARR", "70063", "2026-10-21 08:02:00", "t1"),
        _event("ARR", "70063", "2026-10-21 08:05:00", "t1"),
    ]

    segment = _segment(speed_map.speed_map(DAY, "Red"), "place-alfcl", "place-davis")

    assert segment["travel_times"] == [120]


def test_ignores_other_direction_and_unpaired_trips(events):
    events += [
        # Northbound trip arriving at Alewife: not the southbound Alewife-Davis segment
        _event("DEP", "70064", "2026-10-21 08:00:00", "north", direction_id="1"),
        _event("ARR", "70061", "2026-10-21 08:02:00", "north", direction_id="1"),
        # Left Alewife, never recorded at Davis
        _event("DEP", "70061", "2026-10-21 09:00:00", "lost"),
    ]

    result = speed_map.speed_map(DAY, "Red")

    assert _segment(result, "place-alfcl", "place-davis")["travel_times"] == []
    assert _segment(result, "place-davis", "place-alfcl", direction_id=1)["travel_times"] == [120]


def test_after_midnight_counts_past_end_of_day(events):
    events += [
        _event("DEP", "70061", "2026-10-22 00:30:00", "late"),
        _event("ARR", "70063", "2026-10-22 00:32:00", "late"),
    ]

    segment = _segment(speed_map.speed_map(DAY, "Red"), "place-alfcl", "place-davis")

    assert segment["departures"] == [24 * 3600 + 30 * 60]


def test_every_pair_is_listed_even_without_trips(events):
    result = speed_map.speed_map(DAY, "Blue")

    assert len(result["segments"]) == len(speed_map._segments_by_line()["Blue"])
    assert all(segment["travel_times"] == [] for segment in result["segments"])


@pytest.mark.parametrize(
    ("day", "expected"),
    [
        (date(2026, 10, 21), "business_day"),
        (date(2026, 10, 24), "weekend_or_holiday"),
        (date(2026, 11, 26), "weekend_or_holiday"),  # Thanksgiving
    ],
)
def test_day_type(day, expected):
    assert speed_map.day_type(day) == expected


def test_segments_only_join_stations_on_their_line():
    stations = speed_map._stations_json()
    for line, pairs in speed_map._segments_by_line().items():
        on_line = {station["station"] for station in stations[line]["stations"]}
        for pair in pairs:
            assert pair["from_station"] in on_line and pair["to_station"] in on_line


class TestRoute:
    @pytest.fixture
    def client(self):
        with Client(chalice_app.app) as client:
            yield client

    def test_missing_line_returns_400(self, client):
        assert client.http.get("/api/speedmap/2026-10-21").status_code == 400

    def test_unknown_line_returns_400(self, client):
        assert client.http.get("/api/speedmap/2026-10-21?line=Purple").status_code == 400

    def test_bad_date_returns_400(self, client):
        assert client.http.get("/api/speedmap/not-a-date?line=Red").status_code == 400
