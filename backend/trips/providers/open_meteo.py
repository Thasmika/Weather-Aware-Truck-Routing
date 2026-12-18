"""Open-Meteo hourly forecasts for many places at once."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from math import ceil

from django.core.cache import cache

from trips.domain.geo import Point
from trips.domain.weather import HOUR, Forecast
from trips.errors import TripError

from .http import RateLimited, request

URL = "https://api.open-meteo.com/v1/forecast"
PLACES_PER_REQUEST = 150
PARALLEL_REQUESTS = 4
CACHE_SECONDS = 30 * 60
HOURLY = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")


def rounded(point: Point) -> Point:
    """About half a mile: finer than the forecast itself, and lets routes share places."""
    return round(point[0], 2), round(point[1], 2)


def forecasts(points: list[Point], start: float, end: float) -> dict[Point, Forecast]:
    """Forecasts covering `start` to `end` (UTC epoch seconds), keyed by `rounded(point)`."""
    first = int(start // HOUR) * HOUR
    # One extra hour, because rain and snow are stored at the end of the hour they cover.
    last = (int(end // HOUR) + 1) * HOUR
    places = list(dict.fromkeys(rounded(p) for p in points))

    keys = {f"weather:{p[0]}:{p[1]}:{first}:{last}": p for p in places}
    found = {keys[k]: v for k, v in cache.get_many(keys).items()}
    missing = [p for p in places if p not in found]
    batches = [
        missing[i : i + PLACES_PER_REQUEST] for i in range(0, len(missing), PLACES_PER_REQUEST)
    ]
    if batches:
        with ThreadPoolExecutor(PARALLEL_REQUESTS) as pool:
            fetched: dict[Point, Forecast] = {}
            for batch in pool.map(lambda b: _fetch(b, first, last), batches):
                fetched |= batch
        cache.set_many(
            {f"weather:{p[0]}:{p[1]}:{first}:{last}": f for p, f in fetched.items()},
            CACHE_SECONDS,
        )
        found |= fetched
    return found


def _fetch(places: list[Point], first: int, last: int) -> dict[Point, Forecast]:
    def stamp(epoch: int) -> str:
        return datetime.fromtimestamp(epoch, UTC).strftime("%Y-%m-%dT%H:%M")

    params = {
        "latitude": ",".join(str(p[0]) for p in places),
        "longitude": ",".join(str(p[1]) for p in places),
        "hourly": ",".join(HOURLY),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timeformat": "unixtime",
        "timezone": "UTC",
        "start_hour": stamp(first),
        "end_hour": stamp(last),
    }
    try:
        response = request("weather", "GET", URL, params=params)
    except RateLimited:
        raise TripError(
            "weather_rate_limited",
            "The weather service limit was reached. Wait a minute, or choose a larger "
            "checkpoint interval.",
            status=503,
        ) from None
    if response.status_code != 200:
        raise TripError("weather_unavailable", "The weather service could not answer. Try again.")
    data = response.json()
    results = data if isinstance(data, list) else [data]
    if len(results) != len(places):
        raise _incomplete()
    hours = ceil((last - first) / HOUR) + 1
    return {p: _parse(r["hourly"], first, hours) for p, r in zip(places, results, strict=True)}


def _parse(hourly: dict, first: int, hours: int) -> Forecast:
    columns = [hourly[name] for name in HOURLY]
    # Missing weather must never look like calm weather.
    if hourly["time"][:1] != [first] or any(len(c) != hours or None in c for c in columns):
        raise _incomplete()
    wind, gust, rain, showers, snow = columns
    return Forecast(
        start=first,
        wind_mph=wind,
        gust_mph=gust,
        rain_in_hr=[a + b for a, b in zip(rain, showers, strict=True)],
        snow_in_hr=snow,
    )


def _incomplete() -> TripError:
    return TripError(
        "weather_incomplete",
        "The forecast does not cover this whole trip. Try an earlier departure.",
        status=422,
    )
