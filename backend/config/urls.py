from django.urls import path

from trips.views import HealthView, PlacesView, PlanView

urlpatterns = [
    path("api/health", HealthView.as_view()),
    path("api/places", PlacesView.as_view()),
    path("api/trips/plan", PlanView.as_view()),
]
