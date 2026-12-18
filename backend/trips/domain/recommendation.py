"""Route summaries and ranking. See docs/LOGIC.md sections 6 and 7."""

from dataclasses import dataclass

from .risk import Level


@dataclass(frozen=True)
class Summary:
    miles_by_level: dict[Level, float]
    average_risk: float
    duration_seconds: float
    worst: Level

    @property
    def safe(self) -> bool:
        """Any No Travel checkpoint makes a route unsafe, however short its stretch."""
        return self.worst < Level.NO_TRAVEL


def summarize(levels_and_miles: list[tuple[Level, float]], duration_seconds: float) -> Summary:
    miles = dict.fromkeys(Level, 0.0)
    for level, covered in levels_and_miles:
        miles[level] += covered
    total = sum(miles.values())
    average = sum(level * m for level, m in miles.items()) / total if total else 0.0
    return Summary(miles, average, duration_seconds, max(level for level, _ in levels_and_miles))


def ranking_key(s: Summary) -> tuple:
    """Lower is better. Rounded to what the user sees, so ties are visible ties."""
    return (
        not s.safe,
        round(s.miles_by_level[Level.NO_TRAVEL]),
        round(s.miles_by_level[Level.SEVERE]),
        round(s.miles_by_level[Level.HIGH]),
        round(s.average_risk, 2),
        s.duration_seconds,
    )


def rank(summaries: list[Summary]) -> list[int]:
    """Indexes of the routes, best first."""
    return sorted(range(len(summaries)), key=lambda i: ranking_key(summaries[i]))


def format_duration(seconds: float) -> str:
    minutes = round(seconds / 60)
    hours, minutes = divmod(minutes, 60)
    if not hours:
        return f"{minutes} min"
    return f"{hours} h {minutes} min" if minutes else f"{hours} h"


def avoided_miles(best: Summary, fastest: Summary) -> str:
    """Dangerous miles on the fastest route that the best route does not have."""
    names = ((Level.NO_TRAVEL, "No Travel"), (Level.SEVERE, "Severe"), (Level.HIGH, "High-risk"))
    saved = [
        (round(fastest.miles_by_level[level] - best.miles_by_level[level]), name)
        for level, name in names
    ]
    return " and ".join(f"{miles} {name} miles" for miles, name in saved if miles > 0)


def explain(summaries: list[Summary]) -> str:
    """Why the top-ranked route won, including what it costs in time."""
    order = rank(summaries)
    best = summaries[order[0]]
    if len(order) == 1:
        return "This is the only route available."

    second = summaries[order[1]]
    a, b = ranking_key(best), ranking_key(second)
    decided = next((i for i, (x, y) in enumerate(zip(a, b, strict=True)) if x != y), 5)
    if decided <= 1:
        why = "It has the fewest No Travel miles."
    elif decided == 2:
        why = f"It has the fewest Severe miles: {a[2]}, against {b[2]} on the next best route."
    elif decided == 3:
        why = f"It has the fewest High-risk miles: {a[3]}, against {b[3]} on the next best route."
    elif decided == 4:
        why = f"It has the lowest average risk: {a[4]:.2f}, against {b[4]:.2f} on the next best."
    else:
        why = "Its weather risk matches the next best route, and it is faster."

    fastest = min(summaries, key=lambda s: s.duration_seconds)
    extra = best.duration_seconds - fastest.duration_seconds
    if extra >= 60:
        cost = f"{why} It takes {format_duration(extra)} longer than the fastest route"
        avoided = avoided_miles(best, fastest)
        return f"{cost} but avoids {avoided}." if avoided else f"{cost}."
    if decided < 5:
        return f"{why} It is also the fastest."
    return why
