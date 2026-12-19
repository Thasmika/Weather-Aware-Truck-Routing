# Technology research and decisions

Researched and tested on 2026-12-18. The assessment PDF is the source of truth; this file covers only what it leaves open.

Evidence labels:

- **Tested**: we called the service and saw the result.
- **Official**: stated on the provider's own page.
- **Unverified**: not confirmed yet. Each one has a check in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Chosen stack

| Part | Choice | Why |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | React is required. The app is one screen, so it needs no server rendering. |
| Server data | TanStack Query | Handles loading, errors, cancellation and caching. |
| Styling | Tailwind CSS 4 | Fast to build a consistent UI. |
| Map | MapLibre GL JS 6 | GPU-rendered, open source, no key. |
| Base map | OpenFreeMap | No key or request limit. Style loads with CORS open (tested). |
| Backend | Django 5.2 LTS, Django REST Framework | Django is required. 5.2 runs on local Python 3.11 and hosted 3.12. |
| HTTP client | `httpx` | Timeouts and connection reuse. |
| Time zones | `tzfpy` | Offline coordinate-to-zone lookup in a 2.4 MB package. |
| Routing | TomTom Routing API | Truck mode, vehicle weight, alternatives and per-point travel times. |
| Local routing without a key | Valhalla public server | Truck mode, no key. Development only. |
| Address search | Photon | Autocomplete without a key. |
| Weather | Open-Meteo | Hourly wind, rain and snow, many locations per request, no key. |
| Tests | pytest, Vitest, Playwright | Logic, UI units, and one full user journey. |
| Hosting | Vercel for both parts | Supports Django and avoids Render's one-minute wake-up. |

No database: nothing needs to be stored between visits. A short-lived in-memory cache is enough.

## Routing

| Service | Truck mode | Alternatives | Key | Verdict |
|---|---|---|---|---|
| **TomTom** | Yes, with weight in kg | 0–5 extra; may return fewer | Free, no card | **Primary** |
| Valhalla (public) | Yes | Returned 1–3 in tests | No | Local development only |
| OSRM (public) | No, cars only | Returned 2 in long tests | No | Rejected: not truck routing |
| openrouteservice | Yes | Only for routes under 100 km | Yes | Rejected: distance limit |
| HERE | Yes | Not confirmed | Yes | Spare option if TomTom fails |

### What the tests showed

Valhalla truck mode, with extra routes made by adding a via point when needed:

| Trip | Routes from the API | Distinct routes after via points |
|---|---|---|
| Dallas to Oklahoma City | 3 | 3 |
| Denver to Salt Lake City | 3 | 3 |
| Dallas to Atlanta | 1 | 3 |
| Chicago to Milwaukee | 1 | 2 |
| Chicago to Denver | 2 | 2; via requests exceeded the server's 1,500 km limit |
| Los Angeles to New York | Refused: over 1,500 km | None |

Conclusions:

1. Asking an API for alternatives **does not guarantee 3 routes**. The app needs its own fallback.
2. Via points work, but short trips need a looser "is this route different?" test.
3. Valhalla's public server cannot support long trips, and its maintainers say it is not for production use.

### TomTom facts

- `travelMode=truck` is not listed as beta. `vehicleWeight` is in kilograms. (Official)
- `maxAlternatives` is 0–5, and fewer may be returned. (Official)
- `extendedRouteRepresentation=distance` and `=travelTime` return a `progress` list, which gives accurate checkpoint ETAs. (Official)
- `departAt` accepts a time with a UTC offset. (Official)
- The pricing page shows 20,000 free Routing requests a month, no card needed. Other pages mention 2,500 a day, so check the account dashboard. (Official, conflicting)
- Response time grows with each alternative. On December 19, 2026, 2 extra routes took 2.1–4.8 seconds and 4 took 4.2–12.9, with the same number of distinct routes on the 3 trips tested. The app asks for 2. (Tested)

## Weather

Open-Meteo facts that affect correctness:

| Variable | Meaning | Unit requested |
|---|---|---|
| `wind_speed_10m` | Value at that instant | mph |
| `wind_gusts_10m` | Highest gust in the **preceding** hour | mph |
| `rain` | Total for the **preceding** hour | inch |
| `showers` | Convective rain for the **preceding** hour | inch |
| `snowfall` | Snow **depth** for the **preceding** hour | inch |

- A value stamped 15:00 covers 14:00–15:00. Reading the 14:00 value for a 14:20 arrival would use the wrong hour.
- Rain must be `rain + showers`. Using `rain` alone misses thunderstorms.
- Snowfall is depth, which matches the PDF's inches-per-hour table.
- Forecasts go up to 16 days.

Performance (tested): 250 locations with 50 hourly values each took about 0.3 seconds and 563 KB, with no missing values.

Limits: 600 calls a minute, 5,000 an hour and 10,000 a day, for non-commercial use, with attribution. Open-Meteo's pages do not clearly say how many calls a multi-location request counts as. In our test, 700 locations over three requests within a few seconds were not blocked, but that does not prove how they are counted.

**Main hosting risk:** limits apply per IP address. Open-Meteo warns that apps on shared hosts such as Vercel, Netlify and Render may be limited sooner. We handle this with batching, caching, a clear error message, and a test from the deployed site early on.

Fallbacks, in order, if the deployed site is blocked: move the backend to a host with its own IP address, or use Open-Meteo's paid API key.

## Heatmap rendering

| Approach | Verdict |
|---|---|
| MapLibre `heatmap` layer | Rejected. It shows point **density**, so closely spaced points look like worse weather. |
| Coloured grid squares | Accurate but blocky. Kept as the fallback. |
| **Interpolated canvas on the map** | **Chosen.** Smooth, and every colour represents a real value. |

For smoothness, all 49 hourly frames arrive with the trip. Blending weights are calculated once, so moving the slider only recolours a small canvas and makes no network request. The canvas source uses `animate: false` and refreshes only when the hour or layer changes.

## Hosting

| Option | Finding | Verdict |
|---|---|---|
| **Vercel** | Runs Django; functions may take up to 300 seconds on Hobby | **Chosen** |
| Render free | Sleeps after 15 idle minutes; takes about a minute to wake | Fallback |

This replaces the earlier suggestion of Render for the backend. A reviewer should not open the link and wait a minute. Vercel's own cold start for this app is **unverified** and will be measured.

## Sources

- TomTom: [Calculate Route](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/calculate-route), [pricing](https://docs.tomtom.com/pricing)
- Open-Meteo: [forecast docs](https://open-meteo.com/en/docs), [pricing](https://open-meteo.com/en/pricing), [terms](https://open-meteo.com/en/terms)
- Valhalla: [public server limits](https://github.com/valhalla/valhalla/discussions/3373)
- openrouteservice: [restrictions](https://openrouteservice.org/restrictions/)
- [OpenFreeMap](https://openfreemap.org/), [Photon](https://photon.komoot.io/)
- MapLibre: [CanvasSource](https://www.maplibre.org/maplibre-gl-js/docs/API/classes/CanvasSource/)
- Vercel: [limits](https://vercel.com/docs/limits), [Python runtime](https://vercel.com/docs/functions/runtimes/python)
- Render: [free services](https://render.com/docs/free)
