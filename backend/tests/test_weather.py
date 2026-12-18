import pytest

from trips.domain.weather import Forecast, weather_at

TWO_PM = 1_800_000_000 // 3600 * 3600
FORECAST = Forecast(
    start=TWO_PM,
    wind_mph=[10, 40, 40],
    gust_mph=[11, 55, 60],
    rain_in_hr=[0.9, 0.3, 0.0],
    snow_in_hr=[5.0, 1.0, 0.0],
)


def test_wind_is_interpolated_and_totals_use_the_hour_they_cover():
    weather = weather_at(FORECAST, TWO_PM + 20 * 60)
    assert weather.wind_mph == pytest.approx(20)
    # Rain stamped 2 pm fell between 1 and 2 pm, so a 2:20 arrival needs the 3 pm value.
    assert (weather.gust_mph, weather.rain_in_hr, weather.snow_in_hr) == (55, 0.3, 1.0)


def test_exactly_on_the_hour_looks_ahead():
    weather = weather_at(FORECAST, TWO_PM)
    assert weather.wind_mph == 10
    assert weather.rain_in_hr == 0.3


@pytest.mark.parametrize("offset", [-1, 2 * 3600, 5 * 3600])
def test_time_outside_the_forecast_is_an_error(offset):
    with pytest.raises(ValueError, match="does not cover"):
        weather_at(FORECAST, TWO_PM + offset)
