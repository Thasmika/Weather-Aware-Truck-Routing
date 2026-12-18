# Implementation plan

Read with [LOGIC.md](LOGIC.md) (rules) and [TECHNOLOGY.md](TECHNOLOGY.md) (choices and evidence).

**Limits from the email:** 4 days and 16 work hours. Counting from December 18, aim to submit by December 22, 2026.

**Priority from the PDF:** correctness and clarity over extra features.

## Status

Updated December 18, 2026. Ticked items are built and tested. Still open: TomTom with a real key, deployment, and submission.

## Architecture

```text
Browser (React + MapLibre)
   |  GET  /api/places?q=
   |  POST /api/trips/plan
   v
Django REST API
   |-- Photon       address search
   |-- TomTom       truck routes and travel times
   |-- Open-Meteo   hourly weather
   v
Rules: checkpoints -> risk -> summary -> recommendation
```

One planning request returns the routes, recommendation and heatmap together, so they always use the same forecast. API keys stay on the server.

## Project structure

```text
backend/
  config/                 Django settings and URLs
  trips/
    views.py              HTTP only
    serializers.py        Input validation
    planner.py            Runs the steps in order
    domain/               Pure rules: no Django, no network
      geo.py              Distance, interpolation, corridor grid
      routes.py           Route type shared by all providers
      alternatives.py     Via points and route overlap
      checkpoints.py      Positions, ETAs, represented miles
      weather.py          weather_at()
      risk.py             Thresholds and load rules
      recommendation.py   Summary and ranking
    providers/            One file per external service
      tomtom.py  valhalla.py  open_meteo.py  photon.py
  tests/
frontend/
  src/
    api/                  Typed requests
    features/trip-form/
    features/routes/      Route cards and checkpoint list
    features/map/         Map, route lines, markers
    features/heatmap/     Interpolation, canvas, slider, legend
  e2e/
docs/
README.md
```

## API

`GET /api/places?q=denver` returns up to 5 places with a label, latitude, longitude and time zone.

`POST /api/trips/plan`

```json
{
  "origin": {"label": "Dallas, TX", "lat": 32.78, "lon": -96.80},
  "destination": {"label": "Atlanta, GA", "lat": 33.75, "lon": -84.39},
  "departure_local": "2026-12-19T08:00",
  "load_lb": 42000,
  "interval_miles": 25
}
```

The response contains `recommendation`, `routes` (with `line`, `checkpoints`, `miles_by_level` and `average_risk`), `heatmap` (grid points and 49 frames each of wind, rain and snow), `rules` and `notices`. The exact shape is in `frontend/src/api/types.ts`, and a real example is in `frontend/e2e/fixtures/plan.json`.

Errors share one shape: `{"error": {"code": "weather_rate_limited", "message": "..."}}`.

## Phases

Each phase ends with something that works. Do not start the next one until its checks pass.

### Phase 0: Remove the unknowns

- [ ] Create the GitHub repository, and the TomTom and Vercel accounts **(you)**
- [x] Set up the Django and React projects, formatting, linting, and a CI workflow (not yet run on GitHub)
- [ ] Test TomTom truck alternatives on 5 trips, short to coast-to-coast
- [ ] Deploy a minimal version that calls Open-Meteo from the hosted backend

**Done when:** the live page shows real weather from the hosted backend, and we know how many routes TomTom returns. If weather is blocked or a cold start is over 5 seconds, change the hosting now, not on the last day.

### Phase 1: Rules (40% of the score)

- [x] Write tests from the tables in LOGIC.md first, then the code in `domain/`
- [x] Test values just below, at and just above every threshold
- [x] Test load weights at and 1 lb above 30,000 and 40,000
- [x] Test that represented miles always equal route distance
- [x] Test the preceding-hour rule, time zones and daylight-saving changes
- [x] Test every ranking tie-break and the case where no route is safe

**Done when:** every example in LOGIC.md is a passing test, with no network calls.

### Phase 2: Backend

- [x] TomTom, Open-Meteo and Photon clients with timeouts and one retry
- [x] Valhalla client for local work without a key
- [x] Weather batching, parallel requests and a 30-minute cache
- [x] Three-route fallback with via points
- [x] The two endpoints, validation, error messages and per-user request limits
- [x] Tests using saved API responses, including limit, timeout and missing-data cases

**Done when:** Dallas to Atlanta returns 3 distinct routes with checkpoints, ETAs, risk, a recommendation and 49 heatmap frames. Target: under 5 seconds. Measured locally with Valhalla: usually 2–5 seconds.

### Phase 3: Main interface (40% of the score, with Phase 4)

- [x] Trip form with address suggestions and clear validation
- [x] Map with all 3 routes, coloured by risk, recommended route emphasised
- [x] Checkpoint markers with ETA, weather, level and reason
- [x] Route cards: time, distance, miles by level, average risk, and why it ranks there
- [x] Select a route from either its card or the map
- [x] Loading, empty, error and "no safe route" states

Layout: form and route cards on the left, map filling the rest, slider along the bottom. On phones, the panel sits below the map.

**Done when:** a new user can plan a trip and explain why a route was recommended.

### Phase 4: Heatmap and slider

- [x] Interpolate the grid onto a canvas, clipped to the corridor
- [x] Account for map projection so the weather lines up with the roads
- [x] 0–48 hour slider with play and pause, keyboard control and the real date and time
- [x] Risk, Wind, Rain and Snow layers with a legend
- [x] Truck position at the selected hour

**Done when:** dragging the slider makes no network requests, and each frame updates in under 16 ms on a normal laptop. If it misses that, lower the canvas resolution first. Measured: about 4 ms per frame at 720 pixels wide.

### Phase 5: Quality check

- [x] One Playwright journey: enter a trip, read the result, move the slider
- [ ] Check phone and desktop sizes, keyboard use and colour contrast
- [x] Show risk as text and colour, never colour alone
- [x] Recalculate one live trip by hand and compare it with the app
- [x] Test calm, severe and no-safe-route cases with saved weather
- [x] Remove unused code and check that no keys are in Git history

### Phase 6: Submit

- [x] README: live link, setup, design, assumptions, limits and attribution
- [ ] Test the live site in a private window, on a phone, and after it has been idle
- [ ] Record the Loom walkthrough **(you)**
- [ ] Submit the GitHub, live app and Loom links through the email's question link **(you)**

## Loom outline (5–10 minutes)

1. The problem and a live trip (2 min)
2. Why the app chose that route (1 min)
3. Heatmap and slider (1 min)
4. Risk and ranking code, with tests (2 min)
5. Getting 3 routes, and arrival-time weather (1 min)
6. Assumptions, limits and what comes next (1 min)

## Risks

| Risk | Response |
|---|---|
| TomTom returns fewer than 3 routes | Via-point fallback. It gave Dallas–Atlanta 3 routes in testing, but Chicago–Milwaukee only 2, so the difference test also relaxes |
| Shared hosting IP hits Open-Meteo's limit | Test in Phase 0; cache; change host if needed |
| Long trips at 10 miles need many weather points | Batch them; show a clear message if the limit is reached |
| Weather is calm during the review | Saved severe-weather tests, and show one in the Loom |
| Heatmap is slow | Lower the canvas resolution, then use grid squares |
| Time runs short | Cut in this order: play button, truck marker, gust display. Never cut tests or PDF requirements. |

## Not building

Accounts, saved trips, a database, turn-by-turn directions, rest-break planning, and fuel or toll costs. None are in the PDF.

## PDF coverage

| PDF requirement | Where |
|---|---|
| React + Django | TECHNOLOGY, Phase 0 |
| Origin, destination, departure, load weight | LOGIC 1, Phase 3 |
| 3 routes from a routing API | LOGIC 2, Phase 2 |
| Weather every 10 / 25 / 50 miles at ETA | LOGIC 3 and 4, Phases 1 and 2 |
| Risk and load rules | LOGIC 5, Phase 1 |
| Best route, balancing risk and time | LOGIC 6 and 7, Phase 1 |
| Routes, checkpoints, risk, ETAs and summaries on a map | Phase 3 |
| Corridor heatmap with 0–48 hour slider | LOGIC 8, Phase 4 |
| GitHub, hosted app, Loom | Phases 0 and 6 |
