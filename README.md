# Weather-Aware Truck Routing

A React + Django app that compares three truck routes using the forecast for the time the truck reaches each point, then recommends the safest.

![Three routes from Denver to Salt Lake City, with the weather heatmap](docs/screenshot.png)

**Live app:** https://weather-truck-routing-dun.vercel.app · **Walkthrough:** https://www.loom.com/share/0fc637c597844d69b925e2fec06718f1

## What it does

- Opens on a home page with four numbered steps. The planner is at `/plan`.
- Finds three truck routes that really differ.
- Checks wind, rain and snow every 10, 25 or 50 miles, at the truck's arrival time.
- Applies the risk and load rules, and explains its recommendation.
- Shows a weather heatmap along the routes, with a 0–48 hour slider.
- Keeps the last 20 trips you planned on a History page, to open again as they were. They are saved in your browser only; nothing is stored on the server.

## Run it

You need Python 3.11 or later and Node 22.

Backend, in PowerShell:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
.venv\Scripts\python manage.py runserver
```

Frontend, in a second window:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

**Routing key:** add a free [TomTom](https://developer.tomtom.com) key as `TOMTOM_API_KEY` in `backend/.env`. Without one, the app uses Valhalla's public server, which is for development only and refuses trips over about 900 miles.

## Test it

```powershell
cd backend; .venv\Scripts\python -m pytest
cd frontend; npm test
cd frontend; npm run e2e
```

Tests use saved or fake responses, so they need no network or keys. `npm run e2e` uses Microsoft Edge by default.

## How it works

```text
React + MapLibre  ->  Django REST API  ->  TomTom (routes), Open-Meteo (weather), Photon (addresses)
                           |
                  checkpoints -> risk -> ranking
```

- `backend/trips/domain/`: the rules, with no Django or network code.
- `backend/trips/providers/`: one file per external service.
- `backend/trips/planner.py`: runs the steps in order.
- `frontend/src/features/`: the form, routes, map and heatmap.

More detail: [logic and worked examples](docs/LOGIC.md), [technology choices](docs/TECHNOLOGY.md), [plan](docs/IMPLEMENTATION_PLAN.md).

## Assumptions

The brief leaves these open:

- **No Travel ranks first.** The brief's order starts at Severe, which could otherwise recommend a route with No Travel miles. If every route has No Travel weather, the app recommends none.
- **The worst of wind, rain and snow** sets a checkpoint's risk.
- **Shared edges** between levels take the higher level, so 0.25 in/hr of rain is High.
- **Risk uses sustained wind.** Gusts are shown for information.
- **Load weight is cargo only.** Routing adds 35,000 lb for the empty truck.
- **Driving is non-stop**, without rest breaks.
- **Slider hour 0 is the departure time.**
- **Places are in the contiguous US**, departing within 7 days.

## Limits

- Some places have fewer than three practical routes. The app then shows what it found and says so.
- **Weather uses Open-Meteo's free plan**, which is for non-commercial use and has a per-minute request limit. Planning two long trips within a minute can reach it; the app then asks you to wait a minute and try again. Results are cached for 30 minutes to reduce requests.
- The heatmap blends up to 120 forecast points, so it is coarser on long trips. Risk levels use the forecast at each checkpoint, not the heatmap.

## Deploy to Vercel

Step-by-step instructions, with checks and fixes for common problems: [hosting guide](docs/DEPLOY.md).

Create two projects from this repository.

| Project | Root directory | Environment variables |
|---|---|---|
| API | `backend` | `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` (API host), `FRONTEND_ORIGINS` (app address), `TOMTOM_API_KEY` |
| App | `frontend` | `VITE_API_URL` (API address) |

The API runs Django through `backend/api/index.py`, and `backend/vercel.json` sends every request there. Deploy the API first, then the app with its address, then add the app's address to the API as `FRONTEND_ORIGINS` and redeploy it.

## Credits

Weather by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Map by [OpenFreeMap](https://openfreemap.org/), © OpenMapTiles, data from OpenStreetMap. Address search by [Photon](https://photon.komoot.io/). Terrain on the home page from [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen and its sources).
