"""Tests for scheduled_service.py: picking example days for the service-by-hour chart, and summing
several routes' service for combined bus routes."""

from datetime import date, timedelta

import pytest

from chalicelib import scheduled_service as scheduled_service_module
from chalicelib.scheduled_service import (
    combine_scheduled_service,
    get_next_day_kind_service_levels,
    get_service_levels,
    query_combined_scheduled_service,
)

# Red Line trip counts from the beta API: Christmas runs a Sunday schedule.
TYPICAL_WEEKDAY_TRIPS = 454
HOLIDAY_TRIPS = 342


def day(iso_date, has_exceptions=False, trips=TYPICAL_WEEKDAY_TRIPS):
    """A ScheduledServiceDaily row, with all of a day's trips in its first hour."""
    return {
        "routeId": "Red",
        "date": iso_date,
        "count": trips,
        "serviceMinutes": 0,
        "hasServiceExceptions": has_exceptions,
        "byHour": {"totals": [trips] + [0] * 23},
    }


def days_between(start, end, exception_dates=()):
    """One row per day from start to end inclusive, flagging the given dates as exceptions."""
    rows = []
    current = date.fromisoformat(start)
    while current <= date.fromisoformat(end):
        iso_date = current.isoformat()
        is_exception = iso_date in exception_dates
        rows.append(day(iso_date, is_exception, HOLIDAY_TRIPS if is_exception else TYPICAL_WEEKDAY_TRIPS))
        current += timedelta(days=1)
    return rows


class TestGetNextDayKindServiceLevels:
    @pytest.mark.parametrize(
        "day_kind, expected_date",
        [
            ("weekday", "2026-01-30"),  # Friday
            ("saturday", "2026-01-31"),
            ("sunday", "2026-02-01"),
        ],
    )
    def test_returns_first_day_of_each_kind(self, day_kind, expected_date):
        scheduled_service = days_between("2026-01-30", "2026-02-02")

        result = get_next_day_kind_service_levels(scheduled_service, day_kind)

        assert result == {"date": expected_date, "service_levels": [TYPICAL_WEEKDAY_TRIPS] + [0] * 23}

    def test_returns_none_when_no_day_matches(self):
        scheduled_service = days_between("2026-01-26", "2026-01-30")  # Monday to Friday

        assert get_next_day_kind_service_levels(scheduled_service, "saturday") is None

    def test_missing_by_hour_gives_empty_service_levels(self):
        scheduled_service = [{"date": "2026-01-30", "count": 0, "hasServiceExceptions": False}]

        result = get_next_day_kind_service_levels(scheduled_service, "weekday")

        assert result == {"date": "2026-01-30", "service_levels": []}

    def test_skips_holiday_weekday(self):
        # Christmas (Thursday) has a calendar exception; the Friday after it doesn't.
        scheduled_service = days_between("2025-12-25", "2025-12-26", exception_dates={"2025-12-25"})

        result = get_next_day_kind_service_levels(scheduled_service, "weekday")

        assert result == {"date": "2025-12-26", "service_levels": [TYPICAL_WEEKDAY_TRIPS] + [0] * 23}

    def test_skips_exception_saturday(self):
        # July 4, 2026 is a Saturday.
        scheduled_service = days_between("2026-07-04", "2026-07-11", exception_dates={"2026-07-04"})

        result = get_next_day_kind_service_levels(scheduled_service, "saturday")

        assert result["date"] == "2026-07-11"

    def test_skips_run_of_exception_days(self):
        scheduled_service = days_between(
            "2025-12-31", "2026-01-05", exception_dates={"2025-12-31", "2026-01-01", "2026-01-02"}
        )

        result = get_next_day_kind_service_levels(scheduled_service, "weekday")

        assert result["date"] == "2026-01-05"

    def test_falls_back_to_first_match_when_every_match_has_exceptions(self):
        scheduled_service = [
            day("2025-12-25", has_exceptions=True, trips=HOLIDAY_TRIPS),
            day("2025-12-27"),  # Saturday, not a weekday
            day("2026-01-01", has_exceptions=True, trips=HOLIDAY_TRIPS + 1),
        ]

        result = get_next_day_kind_service_levels(scheduled_service, "weekday")

        assert result == {"date": "2025-12-25", "service_levels": [HOLIDAY_TRIPS] + [0] * 23}

    def test_row_without_exception_flag_counts_as_typical(self):
        scheduled_service = [
            day("2025-12-25", has_exceptions=True, trips=HOLIDAY_TRIPS),
            {"date": "2025-12-26", "byHour": {"totals": [1]}},
        ]

        result = get_next_day_kind_service_levels(scheduled_service, "weekday")

        assert result == {"date": "2025-12-26", "service_levels": [1]}


class TestGetServiceLevels:
    # The example from #1509: Red Line, 2025-12-25 to 2026-01-31.
    HOLIDAYS = {"2025-12-25", "2026-01-01", "2026-01-19"}

    def test_start_skips_holiday_at_start_of_range(self):
        scheduled_service = days_between("2025-12-25", "2026-01-31", self.HOLIDAYS)

        result = get_service_levels(scheduled_service, search_from_end=False)

        assert {kind: levels["date"] for kind, levels in result.items()} == {
            "weekday": "2025-12-26",
            "saturday": "2025-12-27",
            "sunday": "2025-12-28",
        }
        assert result["weekday"]["service_levels"][0] == TYPICAL_WEEKDAY_TRIPS

    def test_end_searches_backwards(self):
        scheduled_service = days_between("2025-12-25", "2026-01-31", self.HOLIDAYS)

        result = get_service_levels(scheduled_service, search_from_end=True)

        assert {kind: levels["date"] for kind, levels in result.items()} == {
            "weekday": "2026-01-30",
            "saturday": "2026-01-31",
            "sunday": "2026-01-25",
        }

    def test_end_skips_holidays_at_end_of_range(self):
        scheduled_service = days_between("2025-12-22", "2026-01-01", {"2025-12-25", "2025-12-31", "2026-01-01"})

        result = get_service_levels(scheduled_service, search_from_end=True)

        assert result["weekday"]["date"] == "2025-12-30"

    def test_does_not_reorder_input(self):
        scheduled_service = days_between("2026-01-26", "2026-01-31")
        original_order = [row["date"] for row in scheduled_service]

        get_service_levels(scheduled_service, search_from_end=True)

        assert [row["date"] for row in scheduled_service] == original_order

    def test_short_range_of_only_holidays_still_returns_them(self):
        scheduled_service = days_between("2025-12-25", "2025-12-25", {"2025-12-25"})

        start = get_service_levels(scheduled_service, search_from_end=False)
        end = get_service_levels(scheduled_service, search_from_end=True)

        assert start["weekday"]["date"] == end["weekday"]["date"] == "2025-12-25"
        assert start["saturday"] is None and start["sunday"] is None


def route_day(iso_date, count, minutes, totals, has_exceptions=False):
    """A ScheduledServiceDaily row for one bus route."""
    return {
        "date": iso_date,
        "count": count,
        "serviceMinutes": minutes,
        "hasServiceExceptions": has_exceptions,
        "byHour": {"totals": totals},
    }


ROUTE_17 = [
    route_day("2026-10-01", 80, 4000, [0, 4, 6]),
    route_day("2026-10-02", 80, 4000, [0, 4, 6]),
]
ROUTE_19 = [
    # Only runs on the second day, and its hourly list is shorter.
    route_day("2026-10-02", 20, 1000, [1, 2]),
]
ROUTES = {"17": ROUTE_17, "19": ROUTE_19}


@pytest.fixture
def fake_query(monkeypatch):
    """Serve ROUTES in place of DynamoDB, recording which routes were queried."""
    calls = []

    def query(start_date, end_date, route_id):
        calls.append(route_id)
        return ROUTES[route_id]

    monkeypatch.setattr(scheduled_service_module, "query_scheduled_service", query)
    return calls


class TestCombineScheduledService:
    def test_sums_per_date(self):
        combined = combine_scheduled_service([ROUTE_17, ROUTE_19])

        assert combined == [
            route_day("2026-10-01", 80, 4000, [0, 4, 6]),
            route_day("2026-10-02", 100, 5000, [1, 6, 6]),
        ]

    def test_does_not_mutate_inputs(self):
        combine_scheduled_service([ROUTE_17, ROUTE_19])

        assert ROUTE_17[1] == route_day("2026-10-02", 80, 4000, [0, 4, 6])

    def test_sorts_by_date(self):
        combined = combine_scheduled_service([ROUTE_19, ROUTE_17])

        assert [d["date"] for d in combined] == ["2026-10-01", "2026-10-02"]

    def test_day_has_exceptions_if_any_route_does(self):
        holiday_route = [route_day("2026-10-02", 10, 500, [1], has_exceptions=True)]

        combined = combine_scheduled_service([ROUTE_17, holiday_route])

        assert [d["hasServiceExceptions"] for d in combined] == [False, True]


class TestQueryCombinedScheduledService:
    def test_single_route_passes_through(self, fake_query):
        result = query_combined_scheduled_service(date(2026, 10, 1), date(2026, 10, 2), "17")

        assert fake_query == ["17"]
        assert result is ROUTE_17

    def test_comma_separated_routes_are_combined(self, fake_query):
        result = query_combined_scheduled_service(date(2026, 10, 1), date(2026, 10, 2), "17, 19")

        assert sorted(fake_query) == ["17", "19"]
        assert [d["count"] for d in result] == [80, 100]

    def test_counts_endpoint_for_combined_routes(self, fake_query):
        result = scheduled_service_module.get_scheduled_service_counts(
            start_date=date(2026, 10, 1), end_date=date(2026, 10, 2), agg="daily", route_id="17,19"
        )

        assert result["counts"] == [{"date": "2026-10-01", "count": 80}, {"date": "2026-10-02", "count": 100}]
        # 2026-10-02 is a Friday: the last weekday in range, with both routes' hourly totals summed.
        assert result["end_date_service_levels"]["weekday"] == {"date": "2026-10-02", "service_levels": [1, 6, 6]}
