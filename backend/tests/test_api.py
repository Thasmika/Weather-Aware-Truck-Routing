from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from trips.serializers import parse_departure

ORIGIN = {"label": "West", "lat": 35.0, "lon": -100.0}
DESTINATION = {"label": "East", "lat": 35.0, "lon": -95.0}


def body(**changes):
    tomorrow = datetime.now(ZoneInfo("America/Chicago")) + timedelta(days=1)
    return {
        "origin": ORIGIN,
        "destination": DESTINATION,
        "departure_local": tomorrow.strftime("%Y-%m-%dT08:20"),
        "load_lb": 20_000,
        "interval_miles": 25,
        **changes,
    }


@pytest.fixture
def plan(services, monkeypatch):
    monkeypatch.setattr("rest_framework.throttling.ScopedRateThrottle.allow_request", allow)
    return lambda **changes: APIClient().post("/api/trips/plan", body(**changes), format="json")


def allow(*_args):
    return True


def test_plan_returns_three_routes_checkpoints_and_49_frames(plan):
    response = plan()
    assert response.status_code == 200
    data = response.json()
    assert [r["rank"] for r in data["routes"]] == [1, 2, 3]
    assert data["notices"] == []
    for route in data["routes"]:
        covered = sum(c["represented_miles"] for c in route["checkpoints"])
        assert covered == pytest.approx(route["distance_miles"], abs=0.2)
        assert route["checkpoints"][0]["eta"] == data["departure_at"]
        assert route["checkpoints"][-1]["eta"] == route["arrival_at"]
        assert route["checkpoints"][0]["rain_in_hr"] == 0.06  # rain plus showers
    heatmap = data["heatmap"]
    for name in ("wind", "rain", "snow"):
        assert len(heatmap[name]) == 49
        assert all(len(frame) == len(heatmap["points"]) for frame in heatmap[name])


def test_a_slower_route_wins_when_the_fastest_is_windy(plan, services):
    services.wind = lambda lat, lon: 50 if abs(lat - 35) < 0.2 and -99 < lon < -96 else 10
    data = plan().json()
    best = data["routes"][0]
    assert best["id"] == data["recommendation"]["route_id"] == "r2"
    assert data["recommendation"]["safe"] is True
    assert "10 min longer" in data["recommendation"]["reason"]


def test_load_weight_turns_severe_wind_into_no_travel(plan, services):
    services.wind = lambda lat, lon: 50
    at_limit = plan(load_lb=30_000).json()
    assert at_limit["routes"][0]["worst_level"] == "severe"
    assert at_limit["recommendation"]["safe"] is True
    over = plan(load_lb=30_001).json()
    assert over["recommendation"]["safe"] is False
    assert all(not r["safe"] for r in over["routes"])


def test_via_points_are_tried_and_a_shortage_is_reported(plan, services):
    services.middles = [35.0]
    data = plan().json()
    assert len(data["routes"]) == 1
    assert data["notices"] == ["Only 1 practical route was found between these places."]
    assert sum("circle" in c.url.path for c in services.calls) == 4


def test_truck_weight_and_departure_reach_the_routing_service(plan, services):
    plan(load_lb=45_000)
    params = services.calls[0].url.params
    assert params["travelMode"] == "truck"
    assert params["vehicleWeight"] == "36287"  # 80,000 lb in kilograms
    assert params["departAt"].endswith("Z")


def test_weather_is_cached_between_requests(plan, services):
    same = body()
    plan(**same)
    before = sum(c.url.host == "api.open-meteo.com" for c in services.calls)
    plan(**same)
    assert sum(c.url.host == "api.open-meteo.com" for c in services.calls) == before


def test_weather_limit_is_explained(plan, services):
    services.weather_status = 429
    response = plan()
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "weather_rate_limited"


def test_server_errors_are_retried_once_then_reported(plan, services):
    services.weather_status = 500
    response = plan(interval_miles=50)
    assert response.json()["error"]["code"] == "weather_unavailable"


@pytest.mark.parametrize(
    "damage",
    [
        lambda h: h["wind_speed_10m"].__setitem__(5, None),
        lambda h: h["snowfall"].pop(),
        lambda h: h["time"].pop(0),
    ],
)
def test_missing_weather_is_an_error_not_low_risk(plan, services, damage):
    services.break_weather = damage
    response = plan()
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "weather_incomplete"


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"load_lb": 0}, "load_lb"),
        ({"load_lb": 80_001}, "load_lb"),
        ({"interval_miles": 30}, "interval_miles"),
        ({"departure_local": "2020-01-01T08:00"}, "departure_local"),
        ({"departure_local": "2099-01-01T08:00"}, "departure_local"),
        ({"departure_local": "tomorrow"}, "departure_local"),
        ({"destination": ORIGIN}, "destination"),
        ({"origin": {"label": "Paris", "lat": 48.8, "lon": 2.3}}, "origin"),
    ],
)
def test_invalid_input_names_the_field(plan, services, changes, field):
    response = plan(**changes)
    assert response.status_code == 400
    assert field in response.json()["error"]["fields"]
    assert services.calls == []


def test_departure_is_read_in_the_origins_time_zone():
    assert parse_departure("2026-12-19T08:00", "America/Denver").hour == 15
    assert parse_departure("2026-12-19T08:00", "America/New_York").hour == 13


@pytest.mark.parametrize("text", ["2026-03-08T02:30", "2026-11-01T01:30"])
def test_times_skipped_or_repeated_by_clock_changes_are_refused(text):
    with pytest.raises(ValidationError):
        parse_departure(text, "America/Chicago")
    parse_departure(text, "America/Phoenix")  # Arizona does not change its clocks.


def test_the_rate_limit_cannot_be_dodged_by_faking_the_forwarded_address():
    """Behind a proxy such as Vercel's, only the last address is real; visitors type the others."""
    client = APIClient()
    statuses = [
        client.get(
            "/api/places",
            {"q": "x"},  # Too short to search, so no outside service is called.
            HTTP_X_FORWARDED_FOR=f"10.0.0.{i % 250}, 203.0.113.9",
        ).status_code
        for i in range(121)
    ]
    assert statuses[:120] == [200] * 120
    assert statuses[120] == 429


def test_a_garbled_reply_from_an_outside_service_gives_a_clear_json_error(monkeypatch):
    """A service may answer with an HTML error page; the visitor still gets our error shape."""
    import httpx

    from trips.providers import http

    garbled = httpx.MockTransport(lambda request: httpx.Response(200, text="<html>oops</html>"))
    monkeypatch.setattr(http, "client", httpx.Client(transport=garbled))
    client = APIClient(raise_request_exception=False)
    response = client.get("/api/places", {"q": "Dallas"})
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "server_error"
    assert "oops" not in response.content.decode()


def test_health_check_answers_without_calling_other_services(services):
    response = APIClient().get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert services.calls == []
