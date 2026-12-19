"""TomTom truck routing."""

from datetime import UTC, datetime

from trips.domain.geo import Point, cumulative_miles, interpolate
from trips.domain.routes import Route
from trips.errors import TripError

from .http import request

URL = "https://api.tomtom.com/routing/1/calculateRoute/{places}/json"
METERS_PER_MILE = 1609.344
KG_PER_LB = 0.45359237
VIA_RADIUS_METERS = 15_000
# Each extra alternative makes TomTom slower: 4 take about twice as long as 2. If these are
# too alike, the planner adds quick via-point requests.
EXTRA_ROUTES = 2


class TomTom:
    name = "TomTom"

    def __init__(self, api_key: str):
        self.api_key = api_key

    def routes(
        self,
        origin: Point,
        destination: Point,
        gross_weight_lb: float,
        departure: float,
        via: Point | None = None,
    ) -> list[Route]:
        places = [f"{origin[0]:.5f},{origin[1]:.5f}", f"{destination[0]:.5f},{destination[1]:.5f}"]
        if via:
            places.insert(1, f"circle({via[0]:.5f},{via[1]:.5f},{VIA_RADIUS_METERS})")
        params = {
            "key": self.api_key,
            "travelMode": "truck",
            "vehicleCommercial": "true",
            "vehicleWeight": round(gross_weight_lb * KG_PER_LB),
            "routeType": "fastest",
            "traffic": "true",
            "maxAlternatives": 0 if via else EXTRA_ROUTES,
            "extendedRouteRepresentation": ["distance", "travelTime"],
        }
        # TomTom rejects times in the past, so a departure of "now" uses its default.
        if departure > datetime.now(UTC).timestamp() + 60:
            params["departAt"] = datetime.fromtimestamp(departure, UTC).strftime(
                "%Y-%m-%dT%H:%M:%SZ"
            )
        response = request(
            "routing", "GET", URL.format(places=":".join(places)), params=params, timeout=15
        )
        if response.status_code in (401, 403):
            raise TripError("routing_not_configured", "The routing service rejected our API key.")
        if response.status_code != 200:
            return []
        return [parse_route(r) for r in response.json().get("routes", [])]


def parse_route(data: dict) -> Route:
    points = [(p["latitude"], p["longitude"]) for leg in data["legs"] for p in leg["points"]]
    along = cumulative_miles(points)
    progress = data["progress"]
    # TomTom gives totals at some points; the rest are interpolated by distance between them.
    known = [along[p["pointIndex"]] for p in progress]
    miles = [p["distanceInMeters"] / METERS_PER_MILE for p in progress]
    seconds = [float(p["travelTimeInSeconds"]) for p in progress]
    return Route(
        points=points,
        miles=[interpolate(a, known, miles) for a in along],
        seconds=[interpolate(a, known, seconds) for a in along],
    )
