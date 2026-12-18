import pytest

from trips.domain.risk import RAIN_IN_HR, SNOW_IN_HR, WIND_MPH, Level, assess, rules_for_client

L, M, H, S, N = Level


@pytest.mark.parametrize(
    ("scale", "value", "expected"),
    [
        (WIND_MPH, 0, L), (WIND_MPH, 24.99, L), (WIND_MPH, 25, M), (WIND_MPH, 34.5, M),
        (WIND_MPH, 34.99, M), (WIND_MPH, 35, H), (WIND_MPH, 44.99, H), (WIND_MPH, 45, S),
        (WIND_MPH, 54.99, S), (WIND_MPH, 55, N), (WIND_MPH, 90, N),
        (RAIN_IN_HR, 0.099, L), (RAIN_IN_HR, 0.10, M), (RAIN_IN_HR, 0.249, M),
        (RAIN_IN_HR, 0.25, H), (RAIN_IN_HR, 0.499, H), (RAIN_IN_HR, 0.50, S),
        (RAIN_IN_HR, 1.00, S), (RAIN_IN_HR, 1.001, N),
        (SNOW_IN_HR, 0.49, L), (SNOW_IN_HR, 0.5, M), (SNOW_IN_HR, 0.99, M),
        (SNOW_IN_HR, 1.0, H), (SNOW_IN_HR, 1.99, H), (SNOW_IN_HR, 2.0, S),
        (SNOW_IN_HR, 3.0, S), (SNOW_IN_HR, 3.01, N),
    ],
)  # fmt: skip
def test_thresholds(scale, value, expected):
    assert scale.classify(value) == expected


@pytest.mark.parametrize(
    ("wind", "rain", "snow", "load", "expected"),
    [
        (24.9, 0, 0, 45_000, L),
        (34.5, 0, 0, 45_000, M),
        (38, 0, 0, 40_000, H),
        (38, 0, 0, 40_001, S),
        (50, 0, 0, 30_000, S),
        (50, 0, 0, 30_001, N),
        (55, 0, 0, 1, N),
        (10, 0.25, 0, 10_000, H),
        (10, 1.00, 0, 10_000, S),
        (10, 0, 3.1, 10_000, N),
    ],
)
def test_examples_from_the_logic_document(wind, rain, snow, load, expected):
    assert assess(wind, rain, snow, load).level == expected


def test_heavy_load_is_raised_only_one_step():
    # 38 mph with a heavy load becomes Severe; it must not then match the 45-54 mph rule.
    assert assess(38, 0, 0, 80_000).level == S


def test_worst_condition_wins_and_is_the_reason():
    risk = assess(38, 0.6, 0, 42_000)
    assert risk.level == S
    assert risk.reason == "Wind 38 mph with a 42,000 lb load, Rain 0.60 in/hr"


@pytest.mark.parametrize(
    ("load", "expected"),
    [(30_000, [0, 1, 2, 3, 4]), (30_001, [0, 1, 2, 4, 4]), (40_001, [0, 1, 3, 4, 4])],
)
def test_client_rules_match_load(load, expected):
    assert rules_for_client(load)["wind_level_with_load"] == expected
