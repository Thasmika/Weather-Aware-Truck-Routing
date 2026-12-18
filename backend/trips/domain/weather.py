"""Reading an hourly forecast at an exact time. See docs/LOGIC.md section 4."""

from dataclasses import dataclass

HOUR = 3600


@dataclass(frozen=True)
class Weather:
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True)
class Forecast:
    """Hourly values at one place. `start` is a UTC epoch second on the hour.

    Wind is measured at the stamped time. Gust, rain and snow cover the hour *before* it.
    """

    start: int
    wind_mph: list[float]
    gust_mph: list[float]
    rain_in_hr: list[float]
    snow_in_hr: list[float]


def weather_at(forecast: Forecast, epoch: float) -> Weather:
    offset = (epoch - forecast.start) / HOUR
    before = int(offset // 1)
    after = before + 1
    if before < 0 or after >= len(forecast.wind_mph):
        raise ValueError("The forecast does not cover this time.")
    part = offset - before
    wind = forecast.wind_mph[before] * (1 - part) + forecast.wind_mph[after] * part
    # The hour containing `epoch` is stored under the hour it ends at.
    return Weather(
        wind_mph=wind,
        gust_mph=forecast.gust_mph[after],
        rain_in_hr=forecast.rain_in_hr[after],
        snow_in_hr=forecast.snow_in_hr[after],
    )
