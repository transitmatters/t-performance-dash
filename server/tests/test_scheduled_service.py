"""Tests for scheduled_service.py — combining several routes' scheduled service into one."""

from datetime import date

from chalicelib import scheduled_service


def day(date_str, count, minutes, totals):
    return {"date": date_str, "count": count, "serviceMinutes": minutes, "byHour": {"totals": totals}}


ROUTE_17 = [
    day("2026-10-01", 80, 4000, [0, 4, 6]),
    day("2026-10-02", 80, 4000, [0, 4, 6]),
]
ROUTE_19 = [
    # Only runs on the second day, and its hourly list is shorter.
    day("2026-10-02", 20, 1000, [1, 2]),
]


def test_combine_sums_per_date():
    combined = scheduled_service.combine_scheduled_service([ROUTE_17, ROUTE_19])
    assert combined == [
        day("2026-10-01", 80, 4000, [0, 4, 6]),
        day("2026-10-02", 100, 5000, [1, 6, 6]),
    ]


def test_combine_does_not_mutate_inputs():
    scheduled_service.combine_scheduled_service([ROUTE_17, ROUTE_19])
    assert ROUTE_17[1] == day("2026-10-02", 80, 4000, [0, 4, 6])


def test_combine_sorts_by_date():
    combined = scheduled_service.combine_scheduled_service([ROUTE_19, ROUTE_17])
    assert [d["date"] for d in combined] == ["2026-10-01", "2026-10-02"]


def test_query_single_route_passes_through(monkeypatch):
    calls = []

    def fake_query(start_date, end_date, route_id):
        calls.append(route_id)
        return ROUTE_17

    monkeypatch.setattr(scheduled_service, "query_scheduled_service", fake_query)
    result = scheduled_service.query_combined_scheduled_service(date(2026, 10, 1), date(2026, 10, 2), "Red")
    assert calls == ["Red"]
    assert result is ROUTE_17


def test_query_comma_separated_routes_are_combined(monkeypatch):
    by_route = {"17": ROUTE_17, "19": ROUTE_19}
    monkeypatch.setattr(
        scheduled_service,
        "query_scheduled_service",
        lambda start_date, end_date, route_id: by_route[route_id],
    )
    result = scheduled_service.query_combined_scheduled_service(date(2026, 10, 1), date(2026, 10, 2), "17, 19")
    assert [d["count"] for d in result] == [80, 100]


def test_counts_endpoint_shape_for_combined_routes(monkeypatch):
    by_route = {"17": ROUTE_17, "19": ROUTE_19}
    monkeypatch.setattr(
        scheduled_service,
        "query_scheduled_service",
        lambda start_date, end_date, route_id: by_route[route_id],
    )
    result = scheduled_service.get_scheduled_service_counts(
        start_date=date(2026, 10, 1), end_date=date(2026, 10, 2), agg="daily", route_id="17,19"
    )
    assert result["counts"] == [{"date": "2026-10-01", "count": 80}, {"date": "2026-10-02", "count": 100}]
    # 2026-10-02 is a Friday: the last weekday in range, with both routes' hourly totals summed.
    assert result["end_date_service_levels"]["weekday"] == {"date": "2026-10-02", "service_levels": [1, 6, 6]}
