"""Shared HTTP client: timeouts, one retry, and errors the user can act on."""

import logging

import httpx

from trips.errors import TripError

logger = logging.getLogger("trips")
client = httpx.Client(
    # Answers normally take 1-2 seconds. A stalled request is better retried than waited for.
    timeout=httpx.Timeout(8, connect=4),
    headers={"User-Agent": "weather-aware-truck-routing"},
    limits=httpx.Limits(max_connections=20),
)


class RateLimited(Exception):
    """The service refused because of too many requests."""


def request(service: str, method: str, url: str, **kwargs) -> httpx.Response:
    """Returns any response below 500 except 429. Retries once on network or server errors."""
    problem = ""
    for _attempt in range(2):
        try:
            response = client.request(method, url, **kwargs)
        except httpx.HTTPError as error:
            problem = type(error).__name__
            continue
        if response.status_code == 429:
            raise RateLimited(service)
        if response.status_code < 500:
            return response
        problem = f"HTTP {response.status_code}"
    # The URL is left out on purpose: it can contain an API key.
    logger.warning("%s failed: %s", service, problem)
    raise TripError(
        f"{service}_unavailable",
        f"The {service} service is not responding. Try again in a moment.",
        status=503,
    )
