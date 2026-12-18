"""One module per external service. Each returns the app's own types."""

from django.conf import settings

from .tomtom import TomTom
from .valhalla import Valhalla


def routing_provider() -> TomTom | Valhalla:
    return TomTom(settings.TOMTOM_API_KEY) if settings.TOMTOM_API_KEY else Valhalla()
