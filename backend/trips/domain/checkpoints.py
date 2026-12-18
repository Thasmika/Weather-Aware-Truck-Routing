"""Where to sample weather along a route, and when. See docs/LOGIC.md section 3."""

from dataclasses import dataclass

from .geo import Point
from .routes import Route


@dataclass(frozen=True)
class Checkpoint:
    mile: float
    position: Point
    eta: float  # UTC epoch seconds
    represented_miles: float


def checkpoint_miles(distance: float, interval: float) -> list[float]:
    """Mile 0, every interval, and the destination."""
    miles = [i * interval for i in range(int(distance // interval) + 1)]
    if distance > miles[-1]:
        miles.append(distance)
    return miles


def represented_miles(miles: list[float]) -> list[float]:
    """Each checkpoint covers the road halfway to its neighbours. Sums to the distance."""
    middles = [(a + b) / 2 for a, b in zip(miles, miles[1:], strict=False)]
    edges = [miles[0], *middles, miles[-1]]
    return [b - a for a, b in zip(edges, edges[1:], strict=False)]


def build_checkpoints(route: Route, interval: float, departure: float) -> list[Checkpoint]:
    miles = checkpoint_miles(route.distance_miles, interval)
    return [
        Checkpoint(
            mile=mile,
            position=route.position_at_mile(mile),
            eta=departure + route.seconds_at_mile(mile),
            represented_miles=covered,
        )
        for mile, covered in zip(miles, represented_miles(miles), strict=True)
    ]
