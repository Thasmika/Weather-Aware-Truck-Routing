from rest_framework.response import Response
from rest_framework.views import APIView

from .planner import plan_trip
from .providers import photon
from .serializers import PlanRequestSerializer

MIN_QUERY, MAX_QUERY = 3, 120


class HealthView(APIView):
    """Says the API is up. Calls no outside service, so it is safe to check often."""

    def get(self, request):
        return Response({"status": "ok"})


class PlacesView(APIView):
    throttle_scope = "places"

    def get(self, request):
        query = " ".join(request.query_params.get("q", "").split())[:MAX_QUERY]
        return Response({"places": photon.search(query) if len(query) >= MIN_QUERY else []})


class PlanView(APIView):
    throttle_scope = "plan"

    def post(self, request):
        serializer = PlanRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        trip = serializer.validated_data
        return Response(
            plan_trip(
                origin=(trip["origin"]["lat"], trip["origin"]["lon"]),
                destination=(trip["destination"]["lat"], trip["destination"]["lon"]),
                departure=trip["departure"],
                load_lb=trip["load_lb"],
                interval_miles=trip["interval_miles"],
            )
        )
