"""One error shape for the whole API: {"error": {"code", "message", "fields"?}}."""

import logging

from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("trips")


class TripError(Exception):
    """A problem we can explain to the user."""

    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _first_messages(detail) -> dict[str, str]:
    fields = {}
    for name, value in detail.items():
        while isinstance(value, (list, dict)):
            value = next(iter(value.values() if isinstance(value, dict) else value))
        fields[name] = str(value)
    return fields


def exception_handler(exc, context):
    if isinstance(exc, TripError):
        logger.warning("%s: %s", exc.code, exc.message)
        return Response({"error": {"code": exc.code, "message": exc.message}}, status=exc.status)

    response = drf_exception_handler(exc, context)
    if response is None:
        # Anything unexpected, such as an outside service sending a reply we cannot read.
        # The details go to the log only, never to the visitor.
        logger.exception("Unexpected error", exc_info=exc)
        error = {"code": "server_error", "message": "Something went wrong. Try again."}
        return Response({"error": error}, status=500)
    if isinstance(exc, ValidationError) and isinstance(exc.detail, dict):
        error = {
            "code": "invalid_input",
            "message": "Check the highlighted fields.",
            "fields": _first_messages(exc.detail),
        }
    elif isinstance(exc, Throttled):
        error = {"code": "too_many_requests", "message": "Too many requests. Wait a minute."}
    else:
        error = {"code": "bad_request", "message": str(getattr(exc, "detail", exc))}
    response.data = {"error": error}
    return response
