"""Chalice application defining the Data Dashboard REST API endpoints."""

import json
import os
import subprocess
import boto3
from urllib.parse import unquote
from chalice import BadRequestError, CORSConfig, ConflictError, Cron, Response, ConvertToMiddleware
from chalice_spec import ChaliceWithSpec, PydanticPlugin, Docs, Resp
from apispec import APISpec
from datetime import date
from datadog_lambda.wrapper import datadog_lambda_wrapper
from ddtrace.trace import tracer
from chalicelib import (
    aggregation,
    cache,
    config,
    data_funcs,
    delays,
    dynamo,
    mbta_v3,
    route_manifest,
    models,
    predictions,
    regional_rail,
    reliability,
    ridership,
    scheduled_service,
    service_hours,
    service_ridership_dashboard,
    shutdowns,
    speed,
    speed_map,
    speed_restrictions,
    static_data,
    weather,
)

spec = APISpec(
    title="Data Dashboard API",
    version="1.0.0",
    openapi_version="3.0.0",
    plugins=[PydanticPlugin()],
)
app = ChaliceWithSpec(app_name="data-dashboard", spec=spec, generate_default_docs=True)

localhost = "localhost:3000"
TM_FRONTEND_HOST = os.environ.get("TM_FRONTEND_HOST", localhost)

# Beta RUM adds these headers to link browser requests to backend traces.
DD_TRACE_HEADERS = [
    "x-datadog-trace-id",
    "x-datadog-parent-id",
    "x-datadog-origin",
    "x-datadog-sampling-priority",
    "traceparent",
    "tracestate",
    "baggage",
]
cors_config = (
    CORSConfig(allow_origin="*", allow_headers=DD_TRACE_HEADERS, max_age=3600)
    if TM_FRONTEND_HOST == localhost
    else CORSConfig(allow_origin=f"https://{TM_FRONTEND_HOST}", allow_headers=DD_TRACE_HEADERS, max_age=3600)
)

# Error responses documented in the OpenAPI spec. Resp is chalice-spec's response descriptor, not chalice.Response.
INVALID_DATE = Resp(models.ErrorResponse, 400, "`user_date` is not a valid YYYY-MM-DD date.")
BAD_REQUEST = Resp(models.ErrorResponse, 400, "A required query parameter is missing or invalid.")
RANGE_TOO_LONG = Resp(models.ErrorResponse, 403, "The date range has too many entries for the aggregation level.")
ROUTE_NOT_FOUND = Resp(models.RouteNotFoundResponse, 404, "No route has this ID.")
CHECKS_FAILED = Resp(models.HealthcheckResponse, 500, "One or more health checks failed.")

if TM_FRONTEND_HOST != localhost:
    app.register_middleware(ConvertToMiddleware(datadog_lambda_wrapper))

STOP_PARAMS = ("stop", "from_stop", "to_stop")


def tag_span_with_request_size(span, query_params):
    """Tag a span with the request's date range and stop count, to tie Lambda memory to request size."""
    if span is None or not query_params:
        return
    start = query_params.get("start_date")
    end = query_params.get("end_date")
    if start and end:
        span.set_tag("tm.start_date", start)
        span.set_tag("tm.end_date", end)
        try:
            span.set_metric("tm.range_days", (parse_user_date(end) - parse_user_date(start)).days + 1)
        except BadRequestError:
            pass
    stop_count = sum(len(query_params.getlist(key)) for key in STOP_PARAMS if key in query_params)
    if stop_count:
        span.set_metric("tm.stop_count", stop_count)


@app.middleware("http")
def tag_request_size(event, get_response):
    # Runs inside the Datadog wrapper, so the current span is the aws.lambda span.
    tag_span_with_request_size(tracer.current_span(), event.query_params)
    return get_response(event)


# Initialize DynamoDB resource based on backend source
if config.BACKEND_SOURCE == "aws":
    dynamo.set_dynamodb_resource()
    speed_restrictions.set_speed_restrictions_table()
    predictions.set_time_predictions_table()


def parse_user_date(user_date: str):
    """Parse a user-provided date string in YYYY-MM-DD format into a date object.

    Args:
      user_date: str: Date string in "YYYY-MM-DD" format.

    Returns:
      date: A datetime.date object.
    """
    try:
        date_split = user_date.split("-")
        [year, month, day] = [int(x) for x in date_split[0:3]]
        return date(year=year, month=month, day=day)
    except ValueError, IndexError:
        raise BadRequestError(f"Invalid date '{user_date}'. Expected format: YYYY-MM-DD.")


def validate_query_params(query_params, required: list[str]):
    """Raise BadRequestError with a descriptive message if any required params are absent."""
    missing = [p for p in required if p not in (query_params or {})]
    if missing:
        raise BadRequestError(f"Missing required query parameter(s): {', '.join(missing)}")


def parse_date_range(query_params) -> tuple[date, date]:
    """Parse the required ``start_date`` and ``end_date``, rejecting a malformed or reversed range.

    A reversed range would otherwise reach DynamoDB's ``BETWEEN`` and fail there as a 500.

    Args:
      query_params: The request's query parameters.

    Returns:
      tuple[date, date]: The start and end dates.
    """
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date = parse_user_date(query_params["start_date"])
    end_date = parse_user_date(query_params["end_date"])
    if start_date > end_date:
        raise BadRequestError("start_date must be on or before end_date.")
    return start_date, end_date


TWO_YEARS_DAYS = 730

SERVICE_AGGS = ("daily", "weekly", "monthly")


def validate_agg(query_params):
    """Reject an ``agg`` other than daily, weekly or monthly, which would otherwise read as weekly."""
    if query_params["agg"] not in SERVICE_AGGS:
        raise BadRequestError(f"Invalid agg '{query_params['agg']}'. Expected one of: {', '.join(SERVICE_AGGS)}.")


def is_large_date_range(query_params):
    start = query_params.get("start_date")
    end = query_params.get("end_date")
    if not start or not end:
        return False
    return (parse_user_date(end) - parse_user_date(start)).days > TWO_YEARS_DAYS


def mutlidict_to_dict(mutlidict):
    """Convert a Chalice MultiDict to a plain dict, preserving multiple values per key as lists.

    Args:
      mutlidict: A Chalice MultiDict from query parameters.

    Returns:
      dict: A dict mapping each key to a list of its values.
    """
    if not mutlidict:
        return {}
    res_dict = {}
    for key in mutlidict.keys():
        res_dict[key] = mutlidict.getlist(key)
    return res_dict


@app.route("/api/healthcheck", cors=cors_config, docs=Docs(responses=[Resp(models.HealthcheckResponse), CHECKS_FAILED]))
def healthcheck():
    """Run API health checks and return pass/fail status with details on any failures."""
    # These functions must return True or False :-)
    checks = {
        "API Key Present": (lambda: len(config.MBTA_V3_API_KEY) > 0),
        "S3 Headway Fetching": (
            lambda: (
                "2020-11-07T10:33:40" in json.dumps(data_funcs.headways(date(year=2020, month=11, day=7), ["70061"]))
            )
        ),
    }

    failed_checks = {}
    for check in checks:
        try:
            check_bool = checks[check]()
            if not check_bool:
                failed_checks[check] = "Check failed :("
        except Exception as e:
            e_str = str(e)
            for secret in config.HEALTHCHECK_HIDE_SECRETS:
                # An unset key is "", and replacing "" would put HIDDEN between every character
                if secret:
                    e_str = e_str.replace(secret, "HIDDEN")
            failed_checks[check] = f"Check threw an exception: {e_str}"

    # Uptime monitors must reach the Lambda, never a cached copy at the edge
    headers = {"Cache-Control": "no-store"}
    if len(failed_checks) == 0:
        return Response(body={"status": "pass"}, status_code=200, headers=headers)

    return Response(
        body={
            "status": "fail",
            "failed_checks_sum": len(failed_checks),
            "failed_checks": failed_checks,
        },
        status_code=500,
        headers=headers,
    )


@app.route(
    "/api/headways/{user_date}",
    cors=cors_config,
    docs=Docs(request=models.HeadwayParams, responses=[Resp(models.HeadwayResponse), INVALID_DATE]),
)
def headways_route(user_date):
    """Retrieve headway data for the given date and stop(s).

    Args:
      user_date: Date string in "YYYY-MM-DD" format.
      Query params - stop: One or more stop IDs.

    Returns:
      Response: JSON response containing headway event data.
    """
    qp = app.current_request.query_params
    stops = qp.getlist("stop") if qp else []
    cache_max_age = cache.get_cache_max_age({"date": user_date}, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_headways(user_date, stops)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request(f"/api/headways/{user_date}", {"stop": stops})
    else:
        date = parse_user_date(user_date)
        data = data_funcs.headways(date, stops)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/dwells/{user_date}",
    cors=cors_config,
    docs=Docs(request=models.DwellParams, responses=[Resp(models.DwellResponse), INVALID_DATE]),
)
def dwells_route(user_date):
    """Retrieve dwell time data for the given date and stop(s).

    Args:
      user_date: Date string in "YYYY-MM-DD" format.
      Query params - stop: One or more stop IDs.

    Returns:
      Response: JSON response containing dwell time event data.
    """
    qp = app.current_request.query_params
    stops = qp.getlist("stop") if qp else []
    cache_max_age = cache.get_cache_max_age({"date": user_date}, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_dwells(user_date, stops)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request(f"/api/dwells/{user_date}", {"stop": stops})
    else:
        date = parse_user_date(user_date)
        data = data_funcs.dwells(date, stops)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/traveltimes/{user_date}",
    cors=cors_config,
    docs=Docs(request=models.TravelTimeParams, responses=[Resp(models.TravelTimeResponse), INVALID_DATE]),
)
def traveltime_route(user_date):
    """Retrieve travel time data between stop pairs for the given date.

    Args:
      user_date: Date string in "YYYY-MM-DD" format.
      Query params - from_stop: One or more origin stop IDs.
      Query params - to_stop: One or more destination stop IDs.

    Returns:
      Response: JSON response containing travel time event data.
    """
    qp = app.current_request.query_params
    from_stops = qp.getlist("from_stop") if qp else []
    to_stops = qp.getlist("to_stop") if qp else []
    cache_max_age = cache.get_cache_max_age({"date": user_date}, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_traveltimes(user_date, from_stops, to_stops)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request(
            f"/api/traveltimes/{user_date}",
            {"from_stop": from_stops, "to_stop": to_stops},
        )
    else:
        date = parse_user_date(user_date)
        data = data_funcs.travel_times(date, from_stops, to_stops)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/speedmap/{user_date}",
    cors=cors_config,
    docs=Docs(
        request=models.SpeedMapParams,
        responses=[
            Resp(models.SpeedMapResponse),
            Resp(
                models.ErrorResponse,
                400,
                "`user_date` is not a valid YYYY-MM-DD date, or `line` is missing or unknown.",
            ),
        ],
    ),
)
def speed_map_route(user_date):
    """Retrieve every trip's running time over each adjacent station pair on a rapid transit line, for one day.

    Args:
      user_date: Date string in "YYYY-MM-DD" format.
      Query params - line: Red, Orange, Blue, Green or Mattapan.

    Returns:
      Response: JSON response with the line's segments and their trips.
    """
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["line"])
    line = query_params["line"]
    if line not in speed_map.lines():
        raise BadRequestError(f"Unknown line: {line}")
    day = parse_user_date(user_date)
    cache_max_age = cache.get_cache_max_age({"date": user_date}, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = {"line": line, "date": user_date, "day_type": speed_map.day_type(day), "segments": []}
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request(f"/api/speedmap/{user_date}", {"line": line})
    else:
        data = speed_map.speed_map(day, line)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/alerts/{user_date}",
    cors=cors_config,
    docs=Docs(request=models.AlertsByDateParams, responses=[Resp(models.AlertsRouteResponse), INVALID_DATE]),
)
def alerts_route(user_date):
    """Retrieve transit alerts for the given date and route(s).

    Args:
      user_date: Date string in "YYYY-MM-DD" format.
      Query params - route: One or more route IDs.

    Returns:
      Response: JSON response containing alert data.
    """
    query_params = mutlidict_to_dict(app.current_request.query_params)
    cache_max_age = cache.get_cache_max_age({"date": user_date})

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_alerts(user_date, query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request(f"/api/alerts/{user_date}", query_params)
    else:
        date = parse_user_date(user_date)
        data = data_funcs.alerts(date, query_params)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/aggregate/traveltimes",
    cors=cors_config,
    docs=Docs(
        request=models.AggregateTravelTimesParams,
        responses=[Resp(models.TravelTimeAggregateResponse), BAD_REQUEST],
    ),
)
def traveltime_aggregate_route():
    """Retrieve aggregated travel time data over a date range, grouped by date."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_aggregate_traveltimes(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/aggregate/traveltimes", query_params)
    else:
        from_stops = query_params.getlist("from_stop")
        to_stops = query_params.getlist("to_stop")
        data = aggregation.travel_times_over_time(start_date, end_date, from_stops, to_stops)

    indent = None if is_large_date_range(query_params) else 4
    return Response(
        body=json.dumps(data, indent=indent, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/aggregate/traveltimes2",
    cors=cors_config,
    docs=Docs(
        request=models.AggregateTravelTimesParams,
        responses=[Resp(models.TravelTimeAggregate2Response), BAD_REQUEST],
    ),
)
def traveltime_aggregate_route_2():
    """Retrieve aggregated travel time data with by-time-of-day and by-date breakdowns."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_aggregate_traveltimes(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/aggregate/traveltimes2", query_params)
    else:
        from_stop = query_params.getlist("from_stop")
        to_stop = query_params.getlist("to_stop")
        data = aggregation.travel_times_all(start_date, end_date, from_stop, to_stop)

    indent = None if is_large_date_range(query_params) else 4
    return Response(
        body=json.dumps(data, indent=indent, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/aggregate/headways",
    cors=cors_config,
    docs=Docs(
        request=models.AggregateHeadwaysParams,
        responses=[Resp(models.HeadwaysAggregateResponse), BAD_REQUEST],
    ),
)
def headways_aggregate_route():
    """Retrieve aggregated headway data over a date range for the given stop(s)."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_aggregate_headways(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/aggregate/headways", query_params)
    else:
        stops = query_params.getlist("stop")
        data = aggregation.headways_over_time(start_date, end_date, stops)

    indent = None if is_large_date_range(query_params) else 4
    return Response(
        body=json.dumps(data, indent=indent, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/aggregate/dwells",
    cors=cors_config,
    docs=Docs(request=models.AggregateDwellsParams, responses=[Resp(models.DwellsAggregateResponse), BAD_REQUEST]),
)
def dwells_aggregate_route():
    """Retrieve aggregated dwell time data over a date range for the given stop(s)."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params, yesterday_max_age=cache.ONE_HOUR)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_aggregate_dwells(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/aggregate/dwells", query_params)
    else:
        stops = query_params.getlist("stop")
        data = aggregation.dwells_over_time(start_date, end_date, stops)

    indent = None if is_large_date_range(query_params) else 4
    return Response(
        body=json.dumps(data, indent=indent, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route("/api/git_id", cors=cors_config, docs=Docs(response=models.GitIdResponse))
def get_git_id():
    """Return the current git commit ID. Only available on localhost."""
    # Only do this on localhost
    if TM_FRONTEND_HOST == localhost:
        git_id = str(subprocess.check_output(["git", "describe", "--always", "--dirty", "--abbrev=10"]))[2:-3]
        return json.dumps({"git_id": git_id})
    else:
        raise ConflictError("Cannot get git id from serverless host")


@app.route(
    "/api/alerts",
    cors=cors_config,
    docs=Docs(request=models.LiveAlertsParams, responses=[Resp(models.LiveAlertsResponse)]),
)
def get_alerts():
    """Fetch current live alerts from the MBTA v3 API."""
    data = mbta_v3.getAlerts(app.current_request.query_params or {})

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.FIFTEEN_MINUTES}",
        },
    )


@app.route(
    "/api/linedelays",
    cors=cors_config,
    docs=Docs(request=models.AlertDelaysByLineParams, responses=[Resp(models.LineDelaysResponse), BAD_REQUEST]),
)
def get_delays_by_line():
    """Retrieve alert-based delay data aggregated by line over a date range."""
    query_params = app.current_request.query_params or {}
    parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_line_delays(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/linedelays", query_params)
    else:
        data = delays.delay_time_by_line(query_params)

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/shutdowns",
    cors=cors_config,
    docs=Docs(request=models.ShutdownsParams, responses=[Resp(models.ShutdownsResponse), BAD_REQUEST]),
)
def get_shutdowns():
    """Retrieve shuttles, suspensions, and station closures on a line that overlap a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["line", "start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_shutdowns(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/shutdowns", query_params)
    else:
        data = shutdowns.get_shutdowns(query_params["line"], start_date, end_date)

    return Response(
        body=json.dumps(data),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/tripmetrics",
    cors=cors_config,
    docs=Docs(
        request=models.TripMetricsByLineParams,
        responses=[Resp(models.TripMetricsResponse), BAD_REQUEST, RANGE_TOO_LONG],
    ),
)
def get_trips_by_line():
    """Retrieve trip metrics (speed, travel time, etc.) aggregated by line over a date range."""
    query_params = app.current_request.query_params or {}
    parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_trip_metrics(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/tripmetrics", query_params)
    else:
        data = speed.trip_metrics_by_line(query_params)

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/bustripmetrics",
    cors=cors_config,
    docs=Docs(
        request=models.BusTripMetricsParams,
        responses=[Resp(models.BusTripMetricsResponse), BAD_REQUEST, RANGE_TOO_LONG],
    ),
)
def get_bus_trip_metrics():
    """Retrieve daily speed/trip metrics for a single bus route over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date", "route"])
    parse_date_range(query_params)
    # Checked here as well as in speed.py so every backend source rejects them alike.
    speed.validate_bus_trip_filters(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_bus_trip_metrics(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/bustripmetrics", query_params)
    else:
        data = speed.trip_metrics_by_bus_route(query_params)

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/crtripmetrics",
    cors=cors_config,
    docs=Docs(
        request=models.CrTripMetricsParams,
        responses=[Resp(models.CrTripMetricsResponse), BAD_REQUEST, RANGE_TOO_LONG],
    ),
)
def get_cr_trip_metrics():
    """Retrieve Commuter Rail fleet metrics for one route, or `all`, over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date", "route"])
    parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = []
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/crtripmetrics", query_params)
    else:
        data = speed.trip_metrics_by_cr_route(query_params)

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/busspeedleaderboard",
    cors=cors_config,
    docs=Docs(
        request=models.BusSpeedLeaderboardParams,
        responses=[Resp(models.BusSpeedLeaderboardResponse), BAD_REQUEST, RANGE_TOO_LONG],
    ),
)
def get_bus_speed_leaderboard():
    """Retrieve the slowest bus routes (by average speed) over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)
    try:
        # 200 comfortably covers every route the dashboard tracks (~115 as of writing), so a
        # "show all" request never gets truncated. The full ranked list is already cached in S3
        # regardless of limit (see bus_speed_leaderboard), so a larger slice costs nothing extra.
        limit = min(max(int(query_params.get("limit", 10)), 1), 200)
    except ValueError:
        raise BadRequestError("Invalid limit parameter.")

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_bus_speed_leaderboard(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/busspeedleaderboard", query_params)
    else:
        data = speed.bus_speed_leaderboard(query_params["start_date"], query_params["end_date"], limit)

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/scheduledservice",
    cors=cors_config,
    docs=Docs(
        request=models.ScheduledServiceParams,
        responses=[Resp(models.GetScheduledServiceResponse), BAD_REQUEST],
    ),
)
def get_scheduled_service():
    """Retrieve scheduled service counts for a route over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["route_id", "start_date", "end_date", "agg"])
    start_date, end_date = parse_date_range(query_params)
    validate_agg(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_scheduled_service(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/scheduledservice", query_params)
    else:
        route_id = query_params["route_id"]
        agg = query_params["agg"]
        data = scheduled_service.get_scheduled_service_counts(
            start_date=start_date,
            end_date=end_date,
            route_id=route_id,
            agg=agg,
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/ridership",
    cors=cors_config,
    docs=Docs(request=models.RidershipParams, responses=[Resp(models.RidershipResponse), BAD_REQUEST]),
)
def get_ridership():
    """Retrieve ridership data for a line over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_ridership(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/ridership", query_params)
    else:
        line_id = query_params.get("line_id")
        data = ridership.get_ridership(
            start_date=start_date,
            end_date=end_date,
            line_id=line_id,
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/station_ridership",
    cors=cors_config,
    docs=Docs(request=models.StationRidershipParams, responses=[Resp(models.StationRidershipResponse), BAD_REQUEST]),
)
def get_station_ridership():
    """Retrieve weekly ridership at each gated station on a rapid transit line over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date", "line_id"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_station_ridership(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/station_ridership", query_params)
    else:
        data = ridership.get_station_ridership(
            start_date=start_date,
            end_date=end_date,
            line_id=query_params["line_id"],
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/bus_stop_ridership",
    cors=cors_config,
    docs=Docs(request=models.BusStopRidershipParams, responses=[Resp(models.BusStopRidershipResponse), BAD_REQUEST]),
)
def get_bus_stop_ridership():
    """Retrieve a bus route's average weekday boardings and alightings at each stop, for each fall season."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["route_id"])
    route_id = query_params["route_id"]
    if not ridership.BUS_ROUTE_ID_REGEX.match(route_id):
        raise BadRequestError(f"Invalid route_id '{route_id}'. Expected a GTFS bus route ID like 28 or 741.")

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_bus_stop_ridership(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/bus_stop_ridership", query_params)
    else:
        data = ridership.get_bus_stop_ridership(route_id)

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            # The MBTA publishes a season about once a year, so a day at the edge is plenty fresh
            "Cache-Control": f"public, max-age={cache.ONE_DAY}",
        },
    )


@app.route(
    "/api/reliability",
    cors=cors_config,
    docs=Docs(request=models.ReliabilityParams, responses=[Resp(models.ReliabilityResponse), BAD_REQUEST]),
)
def get_reliability():
    """Retrieve on-time counts for The RIDE or commuter rail, or headway counts for a subway line or bus route."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["route_id", "start_date", "end_date", "agg"])
    start_date, end_date = parse_date_range(query_params)
    if query_params["agg"] not in reliability.AGGS:
        raise BadRequestError(f"Invalid agg '{query_params['agg']}'. Expected one of: {', '.join(reliability.AGGS)}.")
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_reliability(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/reliability", query_params)
    else:
        data = reliability.get_reliability(
            route_id=query_params["route_id"],
            start_date=start_date,
            end_date=end_date,
            agg=query_params["agg"],
        )

    return Response(
        body=json.dumps(data),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/excess_trip_time",
    cors=cors_config,
    docs=Docs(request=models.ExcessTripTimeParams, responses=[Resp(models.ExcessTripTimeResponse), BAD_REQUEST]),
)
def get_excess_trip_time():
    """Retrieve the MBTA's excess trip time for the Red, Orange or Blue Line: riders and their wait and travel minutes against a baseline."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["line", "start_date", "end_date", "agg"])
    start_date, end_date = parse_date_range(query_params)
    if query_params["line"] not in reliability.EXCESS_TRIP_TIME_LINES:
        raise BadRequestError(
            f"Invalid line '{query_params['line']}'. Expected one of: {', '.join(reliability.EXCESS_TRIP_TIME_LINES)}."
        )
    if query_params["agg"] not in reliability.AGGS:
        raise BadRequestError(f"Invalid agg '{query_params['agg']}'. Expected one of: {', '.join(reliability.AGGS)}.")
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_excess_trip_time(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/excess_trip_time", query_params)
    else:
        data = reliability.get_excess_trip_time(
            line=query_params["line"],
            start_date=start_date,
            end_date=end_date,
            agg=query_params["agg"],
        )

    return Response(
        body=json.dumps(data),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/crscorecard",
    cors=cors_config,
    docs=Docs(request=models.CrScorecardParams, responses=[Resp(models.CrScorecardResponse), BAD_REQUEST]),
)
def get_cr_scorecard():
    """Retrieve a Commuter Rail route's schedule measured against Regional Rail standards."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["route_id", "start_date", "end_date", "agg", "day_kind"])
    start_date, end_date = parse_date_range(query_params)
    if query_params["agg"] not in regional_rail.AGGS:
        raise BadRequestError(f"Invalid agg '{query_params['agg']}'. Expected one of: {', '.join(regional_rail.AGGS)}.")
    if query_params["day_kind"] not in regional_rail.DAY_KINDS:
        raise BadRequestError(
            f"Invalid day_kind '{query_params['day_kind']}'. Expected one of: {', '.join(regional_rail.DAY_KINDS)}."
        )
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = []
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/crscorecard", query_params)
    else:
        data = regional_rail.get_scorecard(
            route_id=query_params["route_id"],
            start_date=start_date,
            end_date=end_date,
            agg=query_params["agg"],
            kind=query_params["day_kind"],
        )

    return Response(
        body=json.dumps(data),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route(
    "/api/weather",
    cors=cors_config,
    docs=Docs(request=models.WeatherParams, responses=[Resp(models.WeatherResponse), BAD_REQUEST]),
)
def get_weather():
    """Retrieve hourly weather observations for a date range (downtown Boston)."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["start_date", "end_date"])
    start_date, end_date = parse_date_range(query_params)
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_weather(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/weather", query_params)
    else:
        data = weather.get_weather(start_date=start_date, end_date=end_date)

    return Response(
        body=json.dumps(data),
        headers={"Content-Type": "application/json", "Cache-Control": f"public, max-age={cache_max_age}"},
    )


@app.route("/api/facilities", cors=cors_config, docs=Docs(response=models.FacilitiesResponse))
def get_facilities():
    """Fetch facility data (elevators, escalators) from the MBTA v3 API."""
    data = mbta_v3.getV3("facilities", app.current_request.query_params or {})

    return Response(
        body=json.dumps(data, indent=4, sort_keys=True, default=str),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.FIFTEEN_MINUTES}",
        },
    )


@app.route(
    "/api/speed_restrictions",
    cors=cors_config,
    docs=Docs(
        request=models.SpeedRestrictionsParams,
        responses=[Resp(models.SpeedRestrictionsResponse), BAD_REQUEST],
    ),
)
def get_speed_restrictions():
    """Retrieve speed restriction data for a line on a given date."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["date", "line_id"])
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_speed_restrictions(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/speed_restrictions", query_params)
    else:
        on_date = query_params["date"]
        line_id = query_params["line_id"]
        data = speed_restrictions.query_speed_restrictions(
            line_id=line_id,
            on_date=on_date,
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/service_hours",
    cors=cors_config,
    docs=Docs(request=models.ServiceHoursParams, responses=[Resp(models.ServiceHoursResponse), BAD_REQUEST]),
)
def get_service_hours():
    """Retrieve delivered service hours for a line over a date range."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["line_id", "start_date", "end_date", "agg"])
    start_date, end_date = parse_date_range(query_params)
    validate_agg(query_params)
    if query_params["line_id"] not in service_hours.ROUTE_IDS_BY_LINE:
        raise BadRequestError(f"Invalid line_id '{query_params['line_id']}'. Expected e.g. line-red.")
    cache_max_age = cache.get_cache_max_age(query_params)

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_service_hours(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/service_hours", query_params)
    else:
        line_id = query_params["line_id"]
        agg = query_params["agg"]
        data = service_hours.get_service_hours(
            single_route_id=line_id,
            start_date=start_date,
            end_date=end_date,
            agg=agg,
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache_max_age}",
        },
    )


@app.route(
    "/api/time_predictions",
    cors=cors_config,
    docs=Docs(request=models.TimePredictionParams, responses=[Resp(models.TimePredictionResponse), BAD_REQUEST]),
)
def get_time_predictions():
    """Retrieve time prediction accuracy data for a route."""
    query_params = app.current_request.query_params or {}
    validate_query_params(query_params, ["route_id"])
    start_date = parse_user_date(query_params["start_date"]) if "start_date" in query_params else None
    end_date = parse_user_date(query_params["end_date"]) if "end_date" in query_params else None
    if start_date and end_date and start_date > end_date:
        raise BadRequestError("start_date must be on or before end_date.")

    if config.BACKEND_SOURCE == "static":
        data = static_data.get_time_predictions(query_params)
    elif config.BACKEND_SOURCE == "prod":
        data = static_data.proxy_request("/api/time_predictions", query_params)
    else:
        route_id = query_params["route_id"]
        data = predictions.query_time_predictions(
            route_id=route_id,
            start_date=start_date,
            end_date=end_date,
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.ONE_HOUR}",
        },
    )


@app.route(
    "/api/service_ridership_dashboard",
    cors=cors_config,
    docs=Docs(response=models.ServiceRidershipDashboardResponse),
)
def get_service_ridership_dashboard():
    """Retrieve combined service and ridership data for the overview dashboard."""
    if config.BACKEND_SOURCE == "static":
        data = static_data.get_service_ridership_dashboard()
    elif config.BACKEND_SOURCE == "prod":
        data = json.dumps(static_data.proxy_request("/api/service_ridership_dashboard", {}))
    else:
        data = service_ridership_dashboard.get_service_ridership_dash_json()

    return Response(
        body=data,
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.ONE_HOUR}",
        },
    )


@app.route("/api/routes", cors=cors_config, docs=Docs(response=models.RoutesResponse))
def get_routes():
    """Get a manifest of all available routes supported in the dashboard.

    Returns:
        Response: JSON response containing route IDs grouped by category
            (rapid_transit, bus, commuter_rail, ferry), cached for one day.
    """
    data = route_manifest.get_all_routes_manifest()

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.ONE_DAY}",
        },
    )


@app.route(
    "/api/stops/{route_id}", cors=cors_config, docs=Docs(responses=[Resp(models.StopsResponse), ROUTE_NOT_FOUND])
)
def get_stops(route_id):
    """Get the stop information for a specific route.

    Args:
        route_id: The route ID to look up stops for. Combined bus routes contain
            slashes ("SL4/SL5"), so callers must percent-encode them ("SL4%2FSL5").

    Returns:
        Response: JSON response containing station/stop data including names, IDs,
            and directions, or a 404 response if the route is not found.
    """
    # API Gateway passes path parameters through without decoding %2F.
    route_id = unquote(route_id)
    data = route_manifest.get_route_stops(route_id)

    if data is None:
        return Response(
            body=json.dumps({"error": f"Route '{route_id}' not found"}),
            status_code=404,
            headers={"Content-Type": "application/json"},
        )

    return Response(
        body=json.dumps(data),
        headers={
            "Content-Type": "application/json",
            "Cache-Control": f"public, max-age={cache.ONE_DAY}",
        },
    )


@app.schedule(Cron(0, 11, "*", "*", "?", "*"), name="render_og_cards")
def render_og_cards(event):
    """Redraw the link-preview cards in static/og/ after data-ingestion's morning refresh."""
    # Imported here so the API handler's cold start doesn't pay for Pillow.
    from chalicelib import og_cards

    count = og_cards.publish(TM_FRONTEND_HOST, boto3.client("s3"))
    print(f"og cards: published {count} cards to {TM_FRONTEND_HOST}")
