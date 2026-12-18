import json
from datetime import datetime
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from django.core.cache import cache

from trips.providers import http


@pytest.fixture(autouse=True)
def clean_cache():
    cache.clear()


@pytest.fixture
def services(monkeypatch, settings):
    """Stands in for every external service, so tests never use the network."""
    settings.TOMTOM_API_KEY = "test-key"
    fake = FakeServices()
    monkeypatch.setattr(http, "client", httpx.Client(transport=httpx.MockTransport(fake.handle)))
    return fake


class FakeServices:
    """Three routes from (35,-100) to (35,-95): direct, north and south."""

    def __init__(self):
        self.calls = []
        self.middles = [35.0, 36.0, 34.0]
        self.wind = lambda lat, lon: 10
        self.weather_status = 200
        self.break_weather = lambda hourly: None

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        host = request.url.host
        if host == "api.tomtom.com":
            return self.tomtom(request)
        if host == "api.open-meteo.com":
            return self.open_meteo(request)
        raise AssertionError(f"Unexpected request to {host}")

    def tomtom(self, request):
        if "circle" in request.url.path:
            return httpx.Response(200, json={"routes": []})
        routes = [tomtom_route(m, 18_000 + i * 600) for i, m in enumerate(self.middles)]
        return httpx.Response(200, json={"routes": routes})

    def open_meteo(self, request):
        if self.weather_status != 200:
            return httpx.Response(self.weather_status, json={"error": True})
        query = {k: v[0] for k, v in parse_qs(urlparse(str(request.url)).query).items()}
        first, last = (
            int(datetime.fromisoformat(query[k] + "+00:00").timestamp())
            for k in ("start_hour", "end_hour")
        )
        times = list(range(first, last + 1, 3600))
        places = zip(query["latitude"].split(","), query["longitude"].split(","), strict=True)
        results = []
        for lat, lon in places:
            wind = self.wind(float(lat), float(lon))
            hourly = {
                "time": list(times),
                "wind_speed_10m": [wind] * len(times),
                "wind_gusts_10m": [wind + 8] * len(times),
                "rain": [0.05] * len(times),
                "showers": [0.01] * len(times),
                "snowfall": [0.0] * len(times),
            }
            self.break_weather(hourly)
            results.append({"hourly": hourly})
        return httpx.Response(200, content=json.dumps(results if len(results) > 1 else results[0]))


def tomtom_route(middle_lat, seconds):
    points = [(35.0, -100.0), (middle_lat, -97.5), (35.0, -95.0)]
    meters = 460_000
    return {
        "legs": [{"points": [{"latitude": a, "longitude": b} for a, b in points]}],
        "progress": [
            {"pointIndex": 0, "distanceInMeters": 0, "travelTimeInSeconds": 0},
            {"pointIndex": 2, "distanceInMeters": meters, "travelTimeInSeconds": seconds},
        ],
    }
