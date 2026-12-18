"""Weather risk levels and load rules from the assessment. See docs/LOGIC.md section 5."""

from dataclasses import dataclass
from enum import IntEnum


class Level(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def key(self) -> str:
        return self.name.lower()


@dataclass(frozen=True)
class Scale:
    """Lower bounds of Moderate, High, Severe and No Travel for one condition."""

    bounds: tuple[float, float, float, float]
    # Wind is No Travel at 55 or more; rain and snow only when *over* the last bound.
    last_bound_inclusive: bool

    def classify(self, value: float) -> Level:
        *lower, last = self.bounds
        if value > last or (self.last_bound_inclusive and value == last):
            return Level.NO_TRAVEL
        return Level(sum(value >= bound for bound in lower))


WIND_MPH = Scale((25, 35, 45, 55), last_bound_inclusive=True)
RAIN_IN_HR = Scale((0.10, 0.25, 0.50, 1.00), last_bound_inclusive=False)
SNOW_IN_HR = Scale((0.5, 1.0, 2.0, 3.0), last_bound_inclusive=False)

# (wind level before load, load must be over this many pounds, level after load)
LOAD_RULES = (
    (Level.SEVERE, 30_000, Level.NO_TRAVEL),
    (Level.HIGH, 40_000, Level.SEVERE),
)


@dataclass(frozen=True)
class Risk:
    level: Level
    reason: str


def wind_level(wind_mph: float, load_lb: float) -> tuple[Level, bool]:
    """Wind level, and whether the load raised it."""
    level = WIND_MPH.classify(wind_mph)
    for before, over_lb, after in LOAD_RULES:
        if level == before and load_lb > over_lb:
            return after, True
    return level, False


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> Risk:
    """The checkpoint's risk is the worst of its wind, rain and snow levels."""
    wind, raised = wind_level(wind_mph, load_lb)
    wind_text = f"Wind {wind_mph:.0f} mph"
    if raised:
        wind_text += f" with a {load_lb:,.0f} lb load"
    candidates = [
        (wind, wind_text),
        (RAIN_IN_HR.classify(rain_in_hr), f"Rain {rain_in_hr:.2f} in/hr"),
        (SNOW_IN_HR.classify(snow_in_hr), f"Snow {snow_in_hr:.1f} in/hr"),
    ]
    level = max(c[0] for c in candidates)
    if level == Level.LOW:
        return Risk(level, "No weather concerns")
    return Risk(level, ", ".join(text for lvl, text in candidates if lvl == level))


def rules_for_client(load_lb: float) -> dict:
    """The thresholds as data, so the heatmap does not need its own copy of the rules."""
    return {
        "levels": [level.key for level in Level],
        "scales": {
            name: {
                "bounds": scale.bounds,
                "last_bound_inclusive": scale.last_bound_inclusive,
            }
            for name, scale in (("wind", WIND_MPH), ("rain", RAIN_IN_HR), ("snow", SNOW_IN_HR))
        },
        # Wind level -> level after this trip's load rules.
        "wind_level_with_load": [
            next((a for b, lb, a in LOAD_RULES if b == level and load_lb > lb), level)
            for level in Level
        ],
    }
