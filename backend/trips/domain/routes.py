"""A route as the rest of the app sees it, whichever provider it came from."""

from dataclasses import dataclass
from functools import cached_property

from .geo import Point, interpolate


@dataclass(frozen=True, eq=False)
class Route:
    points: list[Point]
    # Running totals for each point. The last values are the route's totals.
    miles: list[float]
    seconds: list[float]

    @property
    def distance_miles(self) -> float:
        return self.miles[-1]

    @property
    def duration_seconds(self) -> float:
        return self.seconds[-1]

    def position_at_mile(self, mile: float) -> Point:
        return interpolate(mile, self.miles, self._lats), interpolate(mile, self.miles, self._lons)

    def seconds_at_mile(self, mile: float) -> float:
        return interpolate(mile, self.miles, self.seconds)

    @cached_property
    def _lats(self) -> list[float]:
        return [p[0] for p in self.points]

    @cached_property
    def _lons(self) -> list[float]:
        return [p[1] for p in self.points]
