from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from rest_framework import serializers
from tzfpy import get_tz

from .domain.geo import distance_miles
from .providers.photon import US_BOUNDS

WEST, SOUTH, EAST, NORTH = US_BOUNDS
MAX_LOAD_LB = 80_000
MAX_DAYS_AHEAD = 7
# Filling in the form takes time, so "now" may be a few minutes ago.
PAST_GRACE = timedelta(minutes=15)


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=200)
    lat = serializers.FloatField(min_value=SOUTH, max_value=NORTH)
    lon = serializers.FloatField(min_value=WEST, max_value=EAST)


class PlanRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure_local = serializers.RegexField(
        r"^\d{4}-\d\d-\d\dT\d\d:\d\d$",
        error_messages={"invalid": "Choose a departure date and time."},
    )
    load_lb = serializers.IntegerField(
        min_value=1,
        max_value=MAX_LOAD_LB,
        error_messages={
            "min_value": "Enter a load above 0 lb.",
            "max_value": f"Enter a load of {MAX_LOAD_LB:,} lb or less.",
        },
    )
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50])

    def validate(self, data):
        origin = (data["origin"]["lat"], data["origin"]["lon"])
        destination = (data["destination"]["lat"], data["destination"]["lon"])
        if distance_miles(origin, destination) < 1:
            raise serializers.ValidationError(
                {"destination": "Choose a destination at least 1 mile from the origin."}
            )
        departure = parse_departure(data["departure_local"], get_tz(origin[1], origin[0]))
        now = datetime.now(UTC)
        if departure < now - PAST_GRACE:
            raise serializers.ValidationError(
                {"departure_local": "Choose a departure time in the future (origin local time)."}
            )
        if departure > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(
                {"departure_local": f"Choose a departure within {MAX_DAYS_AHEAD} days."}
            )
        data["departure"] = max(departure, now).timestamp()
        return data


def parse_departure(text: str, timezone: str) -> datetime:
    """Read a local time at the origin, refusing times a clock change skips or repeats."""
    try:
        naive = datetime.strptime(text, "%Y-%m-%dT%H:%M")
    except ValueError:
        raise serializers.ValidationError(
            {"departure_local": "Choose a valid departure date and time."}
        ) from None
    local = naive.replace(tzinfo=ZoneInfo(timezone))
    if local.utcoffset() != local.replace(fold=1).utcoffset():
        raise serializers.ValidationError(
            {"departure_local": "The clocks change at this time. Choose another time."}
        )
    return local.astimezone(UTC)
