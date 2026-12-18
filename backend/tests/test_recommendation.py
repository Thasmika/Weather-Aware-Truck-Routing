from trips.domain.recommendation import Summary, explain, format_duration, rank, summarize
from trips.domain.risk import Level


def summary(no_travel=0, severe=0, high=0, average=0.0, hours=10.0, worst=None):
    if worst is None:
        worst = Level.NO_TRAVEL if no_travel else Level.LOW
    miles = {
        Level.LOW: 0,
        Level.MODERATE: 0,
        Level.HIGH: high,
        Level.SEVERE: severe,
        Level.NO_TRAVEL: no_travel,
    }
    return Summary(miles, average, hours * 3600, worst)


def test_example_from_the_logic_document():
    a = summary(high=50, average=0.40, hours=11)
    b = summary(severe=10, average=0.20, hours=9)
    c = summary(no_travel=5, average=0.10, hours=8)
    assert rank([c, b, a]) == [2, 1, 0]


def test_each_rule_decides_when_the_ones_before_it_tie():
    assert rank([summary(severe=5, hours=1), summary(severe=4, high=90)])[0] == 1
    assert rank([summary(high=5, hours=1), summary(high=4, average=0.9)])[0] == 1
    assert rank([summary(average=0.3, hours=1), summary(average=0.2)])[0] == 1
    assert rank([summary(hours=10), summary(hours=9)])[0] == 1


def test_differences_too_small_to_see_do_not_decide():
    slower = summary(severe=10.1, average=0.301, hours=12)
    faster = summary(severe=10.3, average=0.304, hours=9)
    assert rank([slower, faster])[0] == 1


def test_a_tiny_no_travel_stretch_still_makes_a_route_unsafe():
    tiny = summary(no_travel=0.2, hours=5)
    assert tiny.safe is False
    assert rank([tiny, summary(severe=100, hours=9)])[0] == 1


def test_average_is_weighted_by_miles():
    s = summarize([(Level.LOW, 75), (Level.NO_TRAVEL, 25)], 3600)
    assert s.average_risk == 1.0
    assert s.worst == Level.NO_TRAVEL
    assert sum(s.miles_by_level.values()) == 100


def test_explanation_gives_the_reason_and_the_time_cost():
    text = explain([summary(severe=60, hours=10), summary(severe=0, hours=10.7)])
    assert text == (
        "It has the fewest Severe miles: 0, against 60 on the next best route. "
        "It takes 42 min longer than the fastest route but avoids 60 Severe miles."
    )
    assert "faster" in explain([summary(hours=9), summary(hours=10)])


def test_format_duration():
    assert format_duration(42 * 60) == "42 min"
    assert format_duration(3600) == "1 h"
    assert format_duration(7199) == "2 h"
