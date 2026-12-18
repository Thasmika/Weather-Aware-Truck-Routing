# Hosting guide

How to put Weather-Aware Truck Routing online for free on [Vercel](https://vercel.com). It takes about 15 minutes.

The app is hosted as **two Vercel projects** from the same GitHub repository:

| Project | Folder | What it is |
|---|---|---|
| API | `backend` | The Django API that plans trips |
| App | `frontend` | The React website people open |

```text
Browser ──► App (Vercel, frontend) ──► API (Vercel, backend) ──► TomTom, Open-Meteo, Photon
```

Nothing is stored on the server, so no database is needed.

## Before you start

You need:

- A **GitHub account**, with this repository pushed to it.
- A free **Vercel account**. Sign up with GitHub at https://vercel.com.
- A free **TomTom API key**. Sign up at https://developer.tomtom.com and copy the key from "My Keys". Without a key, the app falls back to Valhalla's public server, which refuses trips over about 900 miles.
- A **Django secret key**. Make one in PowerShell and keep it private:

  ```powershell
  cd backend
  .venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(50))"
  ```

Never put these keys in the code or commit them. They only go into Vercel's settings.

## Step 1: Deploy the API

1. In Vercel, choose **Add New → Project** and import this repository.
2. Give it a name, for example `weather-truck-api`.
3. Set **Root Directory** to `backend`.
4. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `DJANGO_SECRET_KEY` | The secret key you made |
   | `DJANGO_ALLOWED_HOSTS` | The API's address without `https://`, for example `weather-truck-api.vercel.app` |
   | `TOMTOM_API_KEY` | Your TomTom key |

5. Click **Deploy**.
6. Check it: open `https://<your-api>.vercel.app/api/places?q=Denver`. You should see a list of places.

How it works: `backend/vercel.json` sends every request to `backend/api/index.py`, which runs the Django app.

## Step 2: Deploy the app

1. Choose **Add New → Project** again and import the **same** repository.
2. Give it a name, for example `weather-truck-routing`.
3. Set **Root Directory** to `frontend`. Vercel detects Vite by itself.
4. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `VITE_API_URL` | The API's address, for example `https://weather-truck-api.vercel.app`, with no `/` at the end |

5. Click **Deploy**.

## Step 3: Connect the app to the API

The API only answers the app's address, so it needs to know it.

1. Open the **API** project and go to **Settings → Environment Variables**.
2. Add:

   | Name | Value |
   |---|---|
   | `FRONTEND_ORIGINS` | The app's address, for example `https://weather-truck-routing.vercel.app`, with no `/` at the end |

3. Go to **Deployments**, open the menu on the latest deployment and choose **Redeploy**. Changed settings only take effect after a redeploy.

## Step 4: Test the live app

Open the app's address and check:

- [ ] The home page loads, and the 3D map with the moving truck appears.
- [ ] **Start planning** opens the planner.
- [ ] Planning the example trip (Denver to Salt Lake City) shows three routes with checkpoints.
- [ ] A long trip, such as Dallas to Atlanta, also works.
- [ ] The heatmap slider plays smoothly from 0 to 48 hours.

Then add the app's address to the README, next to **Live app**.

## Updating the app

Every `git push` to `main` redeploys both projects automatically.

If you change an environment variable, redeploy that project for it to take effect.

## Troubleshooting

| What you see | Likely cause | Fix |
|---|---|---|
| The API shows **Bad Request (400)** | `DJANGO_ALLOWED_HOSTS` doesn't match the API's address | Set it to the exact address without `https://`, then redeploy |
| The API fails to start, with an error about `DJANGO_SECRET_KEY` | The secret key is missing | Add `DJANGO_SECRET_KEY`, then redeploy |
| The app loads, but planning a trip fails, and the browser console mentions **CORS** | `FRONTEND_ORIGINS` is missing or wrong | Set it to the app's exact address with `https://` and no `/` at the end, then redeploy the API |
| Planning fails and the app calls its own address for `/api/...` | `VITE_API_URL` was missing when the app was built | Add it to the app project, then redeploy the app |
| Long trips fail with a routing error | No TomTom key, so the public Valhalla server refused the trip | Add `TOMTOM_API_KEY` to the API, then redeploy |
| "The weather service is busy" | Open-Meteo's free limit per address was reached | Wait a minute and try again. Results are cached for 30 minutes |

## Free plan limits

Everything above runs on free plans:

- **Vercel Hobby** is free for personal, non-commercial projects.
- **TomTom** allows about 2,500 free requests a day.
- **Open-Meteo** is free for non-commercial use and limits requests per IP address.
- **OpenFreeMap** and **Photon** are free.

For a real product, the next steps would be paid plans, a commercial weather licence, and a hosted database (such as Postgres) if trip history should be kept on the server.
