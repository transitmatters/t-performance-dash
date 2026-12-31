"""Tests for building direction-specific station distances from the MBTA's stop-to-stop distances."""

import pytest

from scripts.update_station_distances import station_distances


def _row(route_id, direction_id, start, end, miles, pattern="A - B"):
    return {
        "properties": {
            "route_id": route_id,
            "direction_id": direction_id,
            "route_pattern_name": pattern,
            "from_station_id": start,
            "to_station_id": end,
            "from_to_miles": miles,
        }
    }


def test_each_direction_keeps_its_own_distance():
    # Stops across an intersection from each other: the two directions are different lengths.
    distances = station_distances(
        [
            _row("Green-E", 0, "brigham", "fenwood", 0.075),
            _row("Green-E", 1, "fenwood", "brigham", 0.154),
        ]
    )

    assert distances["Green"]["brigham"]["fenwood"] == 0.075
    assert distances["Green"]["fenwood"]["brigham"] == 0.154


def test_sums_the_stops_between_only_in_the_direction_of_travel():
    distances = station_distances(
        [
            _row("Red", 0, "alewife", "davis", 1.0),
            _row("Red", 0, "davis", "porter", 0.5),
            _row("Red", 1, "porter", "davis", 0.6),
            _row("Red", 1, "davis", "alewife", 1.1),
        ]
    )

    assert distances["Red"]["alewife"]["porter"] == 1.5
    assert distances["Red"]["porter"]["alewife"] == 1.7


def test_branches_reach_only_stations_down_the_line():
    distances = station_distances(
        [
            _row("Red", 0, "andrew", "jfk", 0.8),
            _row("Red", 0, "jfk", "savin", 0.7, "Alewife - Ashmont"),
            _row("Red", 0, "jfk", "quincy", 3.5, "Alewife - Braintree"),
        ]
    )

    assert distances["Red"]["andrew"] == {"jfk": 0.8, "savin": 1.5, "quincy": 4.3}
    assert "quincy" not in distances["Red"].get("savin", {})


def test_keeps_lines_apart_where_they_share_stations():
    distances = station_distances(
        [
            _row("Orange", 0, "haymarket", "north", 0.236),
            _row("Green-E", 0, "haymarket", "north", 0.235),
        ]
    )

    assert distances["Orange"]["haymarket"]["north"] == 0.236
    assert distances["Green"]["haymarket"]["north"] == 0.235


def test_averages_patterns_stopping_at_different_platforms():
    distances = station_distances(
        [
            _row("Green-B", 0, "gover", "park", 0.258, "Government Center - Boston College"),
            _row("Green-D", 0, "gover", "park", 0.284, "Union Square - Riverside"),
        ]
    )

    assert distances["Green"]["gover"]["park"] == 0.271


def test_rejects_patterns_far_apart():
    with pytest.raises(ValueError):
        station_distances([_row("Red", 0, "a", "b", 1.0, "one"), _row("Red", 0, "a", "b", 1.5, "two")])
