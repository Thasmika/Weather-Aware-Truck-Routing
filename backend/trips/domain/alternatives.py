"""Choosing three routes that really differ. See docs/LOGIC.md section 2."""

from math import cos, radians

from .geo import NearbyIndex, Point, resample
from .routes import Route

ROUTE_COUNT = 3
SAME_ROAD_MILES = 2.0
MAX_DETOUR = 1.5
OVERLAP_LIMITS = (0.80, 0.90, 0.95)
VIA_OFFSETS = (0.15, -0.15, 0.25, -0.25)


def via_points(origin: Point, destination: Point) -> list[Point]:
    """Points either side of the trip's midpoint, at right angles to the direct line."""
    mid_lat, mid_lon = (origin[0] + destination[0]) / 2, (origin[1] + destination[1]) / 2
    scale = cos(radians(mid_lat))
    north, east = destination[0] - origin[0], (destination[1] - origin[1]) * scale
    return [(mid_lat + east * f, mid_lon - north * f / scale) for f in VIA_OFFSETS]


def overlap(route: Route, index: NearbyIndex) -> float:
    """Share of `route` that runs within 2 miles of the indexed route."""
    samples = resample(route.points, route.miles, step=max(1.0, route.distance_miles / 200))
    return sum(index.contains(p) for p in samples) / len(samples)


def choose_distinct(candidates: list[Route]) -> tuple[list[Route], bool]:
    """Fastest route first, then different ones. Also returns whether the test was relaxed."""
    if not candidates:
        return [], False
    ordered = sorted(candidates, key=lambda r: r.duration_seconds)
    longest = ordered[0].duration_seconds * MAX_DETOUR
    ordered = [r for r in ordered if r.duration_seconds <= longest]
    indexes: dict[int, NearbyIndex] = {}

    def index_of(route: Route) -> NearbyIndex:
        if id(route) not in indexes:
            line = resample(route.points, route.miles, step=0.5)
            indexes[id(route)] = NearbyIndex(line, SAME_ROAD_MILES)
        return indexes[id(route)]

    chosen: list[Route] = []
    for limit in OVERLAP_LIMITS:
        for route in ordered:
            if len(chosen) == ROUTE_COUNT:
                break
            if route in chosen:
                continue
            if all(overlap(route, index_of(other)) < limit for other in chosen):
                chosen.append(route)
        if len(chosen) == ROUTE_COUNT:
            return chosen, limit != OVERLAP_LIMITS[0]
    return chosen, len(chosen) > 1
