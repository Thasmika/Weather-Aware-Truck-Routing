from django.urls import path

from trips.views import PlacesView, PlanView

urlpatterns = [
    path("api/places", PlacesView.as_view()),
    path("api/trips/plan", PlanView.as_view()),
]
