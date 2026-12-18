"""Distances along the earth and along a route. Points are (lat, lon)."""

from bisect import bisect_right
from math import asin, ceil, cos, floor, radians, sin, sqrt

Point = tuple[float, float]

EARTH_RADIUS_MILES = 3958.8
MILES_PER_DEGREE = 69.0


def distance_miles(a: Point, b: Point) -> float:
    lat_a, lat_b = radians(a[0]), radians(b[0])
    h = sin((lat_b - lat_a) / 2) ** 2 + cos(lat_a) * cos(lat_b) * sin(radians(b[1] - a[1]) / 2) ** 2
    return 2 * EARTH_RADIUS_MILES * asin(sqrt(h))


def cumulative_miles(points: list[Point]) -> list[float]:
    total = [0.0]
    for a, b in zip(points, points[1:], strict=False):
        total.append(total[-1] + distance_miles(a, b))
    return total


def interpolate(x: float, xs: list[float], ys: list[float]) -> float:
    """Linear interpolation. `xs` must be sorted; values outside it are clamped."""
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    i = bisect_right(xs, x)
    span = xs[i] - xs[i - 1]
    return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / span


def resample(points: list[Point], miles: list[float], step: float) -> list[Point]:
    """Evenly spaced points along a line, including both ends."""
    count = max(1, ceil(miles[-1] / step))
    lats, lons = [p[0] for p in points], [p[1] for p in points]
    at = [miles[-1] * i / count for i in range(count + 1)]
    return [(interpolate(m, miles, lats), interpolate(m, miles, lons)) for m in at]


class NearbyIndex:
    """Answers "is this point within `radius` miles of the line?" using a grid of buckets."""

    def __init__(self, points: list[Point], radius: float):
        self.radius = radius
        self.lat_size = radius / MILES_PER_DEGREE
        widest = max(abs(p[0]) for p in points) + 2 * self.lat_size
        self.lon_size = radius / (MILES_PER_DEGREE * cos(radians(min(widest, 85))))
        self.buckets: dict[tuple[int, int], list[Point]] = {}
        for point in points:
            self.buckets.setdefault(self._key(point), []).append(point)

    def _key(self, p: Point) -> tuple[int, int]:
        return floor(p[0] / self.lat_size), floor(p[1] / self.lon_size)

    def contains(self, p: Point) -> bool:
        row, col = self._key(p)
        return any(
            distance_miles(p, q) <= self.radius
            for r in (row - 1, row, row + 1)
            for c in (col - 1, col, col + 1)
            for q in self.buckets.get((r, c), ())
        )


def corridor_grid(
    lines: list[list[Point]], radius: float, max_points: int
) -> tuple[list[Point], float]:
    """Even grid of points near any line, with spacing widened until it fits `max_points`.

    Returns the points and the spacing in miles. The grid extends half a cell past the
    corridor so its edge is interpolated and not guessed.
    """
    points = [p for line in lines for p in line]
    south, north = min(p[0] for p in points), max(p[0] for p in points)
    west, east = min(p[1] for p in points), max(p[1] for p in points)
    mid_cos = cos(radians((south + north) / 2))

    spacing = 12.0
    while True:
        reach = radius + spacing / 2
        near = NearbyIndex(points, reach)
        lat_step = spacing / MILES_PER_DEGREE
        lon_step = lat_step / mid_cos
        pad_lat, pad_lon = reach / MILES_PER_DEGREE, reach / MILES_PER_DEGREE / mid_cos
        rows = ceil((north - south + 2 * pad_lat) / lat_step) + 1
        cols = ceil((east - west + 2 * pad_lon) / lon_step) + 1
        grid = [
            (south - pad_lat + r * lat_step, west - pad_lon + c * lon_step)
            for r in range(rows)
            for c in range(cols)
        ]
        kept = [p for p in grid if near.contains(p)]
        if len(kept) <= max_points:
            return kept, spacing
        spacing *= max(1.1, sqrt(len(kept) / max_points))


def simplify(points: list[Point], tolerance: float) -> list[int]:
    """Indexes of the points needed to draw the line within `tolerance` degrees.

    Douglas-Peucker, written with a stack because routes have tens of thousands of points.
    """
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        (ay, ax), (by, bx) = points[first], points[last]
        dy, dx = by - ay, bx - ax
        length = dx * dx + dy * dy
        worst, worst_distance = 0, tolerance * tolerance
        for i in range(first + 1, last):
            py, px = points[i][0] - ay, points[i][1] - ax
            t = max(0.0, min(1.0, (px * dx + py * dy) / length)) if length else 0.0
            distance = (px - t * dx) ** 2 + (py - t * dy) ** 2
            if distance > worst_distance:
                worst, worst_distance = i, distance
        if worst:
            keep.add(worst)
            stack += [(first, worst), (worst, last)]
    return sorted(keep)
