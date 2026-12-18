import pytest

from trips.domain.alternatives import choose_distinct, via_points
from trips.domain.checkpoints import build_checkpoints, checkpoint_miles, represented_miles
from trips.domain.geo import (
    NearbyIndex,
    corridor_grid,
    cumulative_miles,
    distance_miles,
    resample,
    simplify,
)
from trips.domain.routes import Route


def make_route(points, seconds=None, pace=60.0):
    miles = cumulative_miles(points)
    return Route(points, miles, seconds or [m * pace for m in miles])


def test_distance_dallas_to_atlanta():
    assert distance_miles((32.78, -96.80), (33.75, -84.39)) == pytest.approx(718, abs=5)


def test_checkpoints_include_both_ends_and_cover_the_whole_route():
    miles = checkpoint_miles(120, 50)
    assert miles == [0, 50, 100, 120]
    assert represented_miles(miles) == [25, 50, 35, 10]


@pytest.mark.parametrize("distance", [0.4, 9.99, 10, 100, 882.7])
@pytest.mark.parametrize("interval", [10, 25, 50])
def test_represented_miles_always_add_up(distance, interval):
    miles = checkpoint_miles(distance, interval)
    assert miles[0] == 0 and miles[-1] == distance
    assert len(set(miles)) == len(miles)
    assert sum(represented_miles(miles)) == pytest.approx(distance)


def test_eta_follows_the_road_speed_not_the_trip_average():
    # First half is slow, second half is fast.
    points = [(35.0, -100.0), (36.0, -100.0), (37.0, -100.0)]
    route = make_route(points, seconds=[0, 6000, 8000])
    half = route.distance_miles / 2
    checkpoints = build_checkpoints(route, interval=half, departure=1_000_000)
    assert [round(c.eta - 1_000_000) for c in checkpoints] == [0, 6000, 8000]


def test_similar_routes_are_dropped_and_the_fastest_is_first():
    straight = make_route([(35.0, -100.0), (35.0, -95.0)])
    same_road = make_route([(35.001, -100.0), (35.001, -95.0)], pace=61)
    north = make_route([(35.0, -100.0), (36.0, -97.5), (35.0, -95.0)])
    south = make_route([(35.0, -100.0), (34.0, -97.5), (35.0, -95.0)], pace=62)
    chosen, relaxed = choose_distinct([south, same_road, north, straight])
    assert chosen == [straight, north, south]
    assert relaxed is False


def test_a_duplicate_is_never_shown_as_another_option():
    straight = make_route([(35.0, -100.0), (35.0, -95.0)])
    copy = make_route([(35.0, -100.0), (35.0, -95.0)], pace=61)
    assert choose_distinct([straight, copy])[0] == [straight]


def test_long_detours_are_rejected():
    straight = make_route([(35.0, -100.0), (35.0, -95.0)])
    detour = make_route([(35.0, -100.0), (39.0, -97.5), (35.0, -95.0)])
    assert choose_distinct([straight, detour])[0] == [straight]


def test_via_points_sit_on_both_sides_of_the_trip():
    points = via_points((35.0, -100.0), (35.0, -90.0))
    assert [round(p[1], 6) for p in points] == [-95.0] * 4
    assert points[0][0] > 35 > points[1][0]


def test_nearby_index_matches_direct_distance():
    line = resample([(40.0, -105.0), (41.0, -100.0)], cumulative_miles([(40, -105), (41, -100)]), 2)
    index = NearbyIndex(line, 25)
    for lat in (39.0, 39.8, 40.5, 41.2, 42.0):
        for lon in (-105.6, -103.1, -100.2, -99.4):
            direct = min(distance_miles((lat, lon), q) for q in line) <= 25
            assert index.contains((lat, lon)) is direct


def test_corridor_grid_respects_the_limit_and_surrounds_the_route():
    line = resample([(34.0, -118.0), (40.7, -74.0)], cumulative_miles([(34, -118), (40.7, -74)]), 5)
    grid, spacing = corridor_grid([line], radius=25, max_points=200)
    assert 50 < len(grid) <= 200
    for place in line:
        assert min(distance_miles(place, g) for g in grid) < spacing


def test_simplify_keeps_ends_and_corners():
    points = [(0.0, 0.0), (0.0, 0.5), (0.0, 1.0), (1.0, 1.0)]
    assert simplify(points, tolerance=0.001) == [0, 2, 3]
