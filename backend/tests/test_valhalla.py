import pytest

from trips.providers.valhalla import decode_polyline6, parse_trip


def test_decode_polyline6():
    # (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
    points = decode_polyline6("_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI")
    assert points == [(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)]


def test_maneuver_times_become_running_totals():
    trip = {
        "legs": [
            {
                "shape": "_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI",
                "maneuvers": [
                    {"end_shape_index": 1, "length": 160, "time": 9000},
                    {"end_shape_index": 2, "length": 340, "time": 18000},
                    {"end_shape_index": 2, "length": 0, "time": 0},
                ],
            }
        ]
    }
    route = parse_trip(trip)
    assert route.miles == pytest.approx([0, 160, 500])
    assert route.seconds == pytest.approx([0, 9000, 27000])
