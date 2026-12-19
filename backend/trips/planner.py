"""Plans a trip: routes, checkpoints, weather, risk, recommendation and heatmap."""

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

from tzfpy import get_tz

from .domain.alternatives import ROUTE_COUNT, choose_distinct, via_points
from .domain.checkpoints import Checkpoint, build_checkpoints
from .domain.geo import Point, corridor_grid, resample, simplify
from .domain.recommendation import Summary, explain, rank, summarize
from .domain.risk import Level, Risk, assess, rules_for_client
from .domain.routes import Route
from .domain.weather import HOUR, Forecast, Weather, weather_at
from .errors import TripError
from .providers import routing_provider
from .providers.http import RateLimited
from .providers.open_meteo import forecasts, rounded

logger = logging.getLogger("trips")

EMPTY_TRUCK_LB = 35_000
LEGAL_GROSS_LB = 80_000
CORRIDOR_MILES = 25
# The weather service limit counts every place, so fewer points means fewer refusals.
HEATMAP_POINTS = 120
HEATMAP_HOURS = 48
# About 80 meters: invisible at the zoom levels used for planning.
LINE_TOLERANCE_DEGREES = 0.0008


def plan_trip(
    origin: Point, destination: Point, departure: float, load_lb: int, interval_miles: int
) -> dict:
    started = time.perf_counter()
    routes, notices = find_routes(origin, destination, load_lb + EMPTY_TRUCK_LB, departure)
    routed = time.perf_counter()

    checkpoints = [build_checkpoints(r, interval_miles, departure) for r in routes]
    lines = [resample(r.points, r.miles, step=5) for r in routes]
    grid, spacing = corridor_grid(lines, CORRIDOR_MILES, HEATMAP_POINTS)

    last_arrival = departure + max(r.duration_seconds for r in routes)
    weather = forecasts(
        [c.position for route in checkpoints for c in route] + grid,
        start=departure,
        end=max(last_arrival, departure + HEATMAP_HOURS * HOUR),
    )
    fetched = time.perf_counter()

    assessed = [[assess_checkpoint(c, weather, load_lb) for c in route] for route in checkpoints]
    summaries = [
        summarize(
            [(risk.level, c.represented_miles) for c, _, risk in route], routes[i].duration_seconds
        )
        for i, route in enumerate(assessed)
    ]
    order = rank(summaries)
    if load_lb + EMPTY_TRUCK_LB > LEGAL_GROSS_LB:
        notices.append(
            f"With a {EMPTY_TRUCK_LB:,} lb empty truck, this load is over the "
            f"{LEGAL_GROSS_LB:,} lb federal limit and may need a permit."
        )

    result = {
        "departure_at": iso(departure),
        "recommendation": {
            "route_id": f"r{order[0] + 1}",
            "safe": summaries[order[0]].safe,
            "reason": explain(summaries),
        },
        "routes": [
            describe_route(i, position + 1, routes[i], assessed[i], summaries[i], departure)
            for position, i in enumerate(order)
        ],
        "heatmap": describe_heatmap(grid, spacing, weather, departure),
        "rules": rules_for_client(load_lb),
        "notices": notices,
    }
    logger.info(
        "Planned %d routes and %d weather places: routing %.1fs, weather %.1fs, other %.1fs",
        len(routes),
        len(weather),
        routed - started,
        fetched - routed,
        time.perf_counter() - fetched,
    )
    return result


def find_routes(
    origin: Point, destination: Point, gross_lb: float, departure: float
) -> tuple[list[Route], list[str]]:
    """Three different routes, adding via points when the routing API offers too few."""
    provider = routing_provider()

    def fetch(via: Point | None) -> list[Route]:
        return provider.routes(origin, destination, gross_lb, departure, via)

    try:
        candidates = fetch(None)
    except RateLimited:
        raise TripError(
            "routing_rate_limited", "The routing service is busy. Wait a minute and retry.", 503
        ) from None
    if not candidates:
        raise TripError(
            "no_route", "No truck route was found between these places. Try others nearby.", 422
        )

    chosen, relaxed = choose_distinct(candidates)
    if len(chosen) < ROUTE_COUNT or relaxed:

        def fetch_extra(via: Point) -> list[Route]:
            try:
                return fetch(via)
            except (RateLimited, TripError) as error:
                logger.warning("Skipped an extra route: %s", type(error).__name__)
                return []

        with ThreadPoolExecutor(4) as pool:
            for extra in pool.map(fetch_extra, via_points(origin, destination)):
                candidates += extra
        chosen, relaxed = choose_distinct(candidates)

    if len(chosen) < ROUTE_COUNT:
        if len(chosen) == 1:
            return chosen, ["Only 1 practical route was found between these places."]
        return chosen, [f"Only {len(chosen)} routes that differ enough to compare were found."]
    if relaxed:
        return chosen, ["These places have few alternatives, so the routes share long stretches."]
    return chosen, []


def assess_checkpoint(
    checkpoint: Checkpoint, weather: dict[Point, Forecast], load_lb: int
) -> tuple[Checkpoint, Weather, Risk]:
    at_eta = weather_at(weather[rounded(checkpoint.position)], checkpoint.eta)
    risk = assess(at_eta.wind_mph, at_eta.rain_in_hr, at_eta.snow_in_hr, load_lb)
    return checkpoint, at_eta, risk


def describe_route(
    index: int,
    position: int,
    route: Route,
    assessed: list[tuple[Checkpoint, Weather, Risk]],
    summary: Summary,
    departure: float,
) -> dict:
    kept = simplify(route.points, LINE_TOLERANCE_DEGREES)
    arrival = departure + route.duration_seconds
    end = route.points[-1]
    return {
        "id": f"r{index + 1}",
        "rank": position,
        "safe": summary.safe,
        "distance_miles": round(route.distance_miles, 1),
        "duration_seconds": round(route.duration_seconds),
        "arrival_at": iso(arrival),
        "arrival_timezone": get_tz(end[1], end[0]),
        "average_risk": round(summary.average_risk, 2),
        "worst_level": summary.worst.key,
        "miles_by_level": {lvl.key: round(summary.miles_by_level[lvl], 1) for lvl in Level},
        "line": {
            "coordinates": [
                [round(route.points[i][1], 5), round(route.points[i][0], 5)] for i in kept
            ],
            "miles": [round(route.miles[i], 2) for i in kept],
            "seconds": [round(route.seconds[i]) for i in kept],
        },
        "checkpoints": [
            {
                "mile": round(c.mile, 1),
                "lat": round(c.position[0], 5),
                "lon": round(c.position[1], 5),
                "eta": iso(c.eta),
                "timezone": get_tz(c.position[1], c.position[0]),
                "wind_mph": round(w.wind_mph, 1),
                "gust_mph": round(w.gust_mph, 1),
                "rain_in_hr": round(w.rain_in_hr, 3),
                "snow_in_hr": round(w.snow_in_hr, 2),
                "level": risk.level.key,
                "reason": risk.reason,
                "represented_miles": round(c.represented_miles, 2),
            }
            for c, w, risk in assessed
        ],
    }


def describe_heatmap(
    grid: list[Point], spacing: float, weather: dict[Point, Forecast], departure: float
) -> dict:
    """One value per grid point for each hour from departure to 48 hours later."""
    wind, rain, snow = [], [], []
    series = [weather[rounded(p)] for p in grid]
    for hour in range(HEATMAP_HOURS + 1):
        frame = [weather_at(s, departure + hour * HOUR) for s in series]
        wind.append([round(w.wind_mph, 1) for w in frame])
        rain.append([round(w.rain_in_hr, 3) for w in frame])
        snow.append([round(w.snow_in_hr, 2) for w in frame])
    return {
        "points": [[round(p[1], 4), round(p[0], 4)] for p in grid],
        "spacing_miles": round(spacing, 1),
        "radius_miles": CORRIDOR_MILES,
        "wind": wind,
        "rain": rain,
        "snow": snow,
    }


def iso(epoch: float) -> str:
    return datetime.fromtimestamp(round(epoch), UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
