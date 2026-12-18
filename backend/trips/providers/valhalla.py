"""Valhalla's public server: truck routing without a key, for local development.

It refuses trips over 1,500 km and is not meant for production use.
"""

from trips.domain.geo import Point, cumulative_miles, interpolate
from trips.domain.routes import Route
from trips.errors import TripError

from .http import request

URL = "https://valhalla1.openstreetmap.de/route"
TONNES_PER_LB = 0.00045359237
VIA_RADIUS_METERS = 5_000
TOO_LONG = 154


class Valhalla:
    name = "Valhalla"

    def routes(
        self,
        origin: Point,
        destination: Point,
        gross_weight_lb: float,
        departure: float,
        via: Point | None = None,
    ) -> list[Route]:
        locations = [{"lat": p[0], "lon": p[1]} for p in (origin, destination)]
        if via:
            stop = {"lat": via[0], "lon": via[1], "type": "through", "radius": VIA_RADIUS_METERS}
            locations.insert(1, stop)
        body = {
            "locations": locations,
            "costing": "truck",
            "costing_options": {"truck": {"weight": round(gross_weight_lb * TONNES_PER_LB, 1)}},
            "alternates": 0 if via else 2,
            "units": "miles",
            "directions_type": "maneuvers",
        }
        response = request("routing", "POST", URL, json=body, timeout=15)
        data = response.json()
        if response.status_code != 200:
            if data.get("error_code") == TOO_LONG and not via:
                raise TripError(
                    "trip_too_long",
                    "This trip is over about 900 miles, the limit of the routing service used "
                    "without a TomTom key. Choose a shorter trip or add a key.",
                    status=422,
                )
            return []
        trips = [data["trip"], *(a["trip"] for a in data.get("alternates", []))]
        return [parse_trip(t) for t in trips]


def parse_trip(trip: dict) -> Route:
    points: list[Point] = []
    indexes, miles, seconds = [0], [0.0], [0.0]
    for leg in trip["legs"]:
        start = len(points)
        points += decode_polyline6(leg["shape"])
        for step in leg["maneuvers"]:
            end = start + step["end_shape_index"]
            if end > indexes[-1]:
                indexes.append(end)
                miles.append(miles[-1])
                seconds.append(seconds[-1])
            miles[-1] += step["length"]
            seconds[-1] += step["time"]
    along = cumulative_miles(points)
    known = [along[i] for i in indexes]
    return Route(
        points=points,
        miles=[interpolate(a, known, miles) for a in along],
        seconds=[interpolate(a, known, seconds) for a in along],
    )


def decode_polyline6(text: str) -> list[Point]:
    values, value, shift = [], 0, 0
    for char in text:
        byte = ord(char) - 63
        value |= (byte & 31) << shift
        shift += 5
        if byte < 32:
            values.append(~(value >> 1) if value & 1 else value >> 1)
            value, shift = 0, 0
    points, lat, lon = [], 0, 0
    for d_lat, d_lon in zip(values[::2], values[1::2], strict=True):
        lat, lon = lat + d_lat, lon + d_lon
        points.append((lat / 1e6, lon / 1e6))
    return points
