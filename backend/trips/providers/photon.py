"""Photon address search, limited to the contiguous United States."""

from django.core.cache import cache
from tzfpy import get_tz

from trips.errors import TripError

from .http import RateLimited, request

URL = "https://photon.komoot.io/api/"
US_BOUNDS = (-125.0, 24.0, -66.5, 49.5)  # west, south, east, north
MAX_RESULTS = 5
CACHE_SECONDS = 24 * 3600


def search(query: str) -> list[dict]:
    key = "places:" + query.lower().encode().hex()[:200]
    cached = cache.get(key)
    if cached is not None:
        return cached
    params = {"q": query, "limit": 15, "lang": "en", "bbox": ",".join(map(str, US_BOUNDS))}
    try:
        response = request("search", "GET", URL, params=params)
    except RateLimited:
        raise TripError("search_busy", "Address search is busy. Try again.", 503) from None
    if response.status_code != 200:
        raise TripError("search_unavailable", "Address search is not available. Try again.")

    places: dict[str, dict] = {}
    for feature in response.json()["features"]:
        info = feature["properties"]
        if info.get("countrycode") != "US":
            continue
        lon, lat = feature["geometry"]["coordinates"]
        label = make_label(info)
        places.setdefault(
            label,
            {
                "label": label,
                "lat": round(lat, 5),
                "lon": round(lon, 5),
                "timezone": get_tz(lon, lat),
            },
        )
    results = list(places.values())[:MAX_RESULTS]
    cache.set(key, results, CACHE_SECONDS)
    return results


def make_label(info: dict) -> str:
    street = " ".join(filter(None, [info.get("housenumber"), info.get("street")]))
    parts = [info.get("name"), street, info.get("city") or info.get("county"), info.get("state")]
    return ", ".join(dict.fromkeys(filter(None, parts)))
