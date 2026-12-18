import { ArrowRight } from 'lucide-react'
import type { PlannedTrip } from '../api/types'
import routeMap from '../assets/route-map.jpg'
import { LEVEL_COLOR, LEVEL_NAME, LEVELS } from '../lib/levels'
import { PageLink } from '../lib/PageLink'

const THRESHOLDS = [
  { name: 'Wind', unit: 'mph', values: ['Under 25', '25–34', '35–44', '45–54', '55 or more'] },
  { name: 'Rain', unit: 'in/hr', values: ['Under 0.10', '0.10–0.25', '0.25–0.50', '0.50–1.00', 'Over 1.00'] },
  { name: 'Snow', unit: 'in/hr', values: ['Under 0.5', '0.5–1.0', '1.0–2.0', '2.0–3.0', 'Over 3.0'] },
]

const STEPS = [
  {
    to: '/plan',
    name: 'Plan a trip',
    text: 'Enter your own origin, destination, departure and load.',
  },
  {
    to: '/plan?show=routes',
    name: 'Compare routes',
    text: 'See three routes side by side, and which one is safest.',
  },
  {
    to: '/plan?show=checkpoints',
    name: 'Check checkpoints',
    text: 'Read the arrival time, weather and risk along the road.',
  },
  {
    to: '/plan?show=heatmap',
    name: 'Watch the weather',
    text: 'Play the heatmap through the next 48 hours.',
  },
]

export default function HomePage({ planned }: { planned: PlannedTrip | null }) {
  return (
    <main>
      <section className="overflow-hidden bg-brand text-white lg:grid lg:min-h-[86svh] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch">
        <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:py-16 lg:pr-12 lg:pl-[max(2.5rem,calc((100vw-80rem)/2+2.5rem))]">
          <p className="text-lg font-bold">Weather-Aware Truck Routing</p>
          <h1 className="mt-6 text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-5xl xl:text-6xl">
            Know the weather ahead before you drive into it
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg text-pretty text-[#d3e5e9]">
            Enter your trip and load. See three truck routes, checked against the forecast for the
            time you reach each point, and which one is safest.
          </p>
          <PageLink
            to="/plan"
            className="mt-8 inline-flex h-14 items-center gap-2.5 self-start rounded-md bg-white px-7 text-xl font-bold text-brand transition-colors hover:bg-[#d9ecef] focus-visible:outline-white"
          >
            Plan a trip
            <ArrowRight size={22} strokeWidth={2.5} aria-hidden />
          </PageLink>
        </div>
        <figure className="relative min-h-72 sm:min-h-96">
          <img
            src={routeMap}
            alt="Map of three truck routes from Denver to Salt Lake City. The northern route crosses dangerous wind near Cheyenne."
            className="absolute inset-0 h-full w-full object-cover object-[75%_50%]"
          />
          <figcaption className="absolute right-0 bottom-0 bg-white/90 px-2 py-1 text-xs text-ink">
            Example trip. Weather: Open-Meteo. Map: OpenFreeMap © OpenMapTiles, data from
            OpenStreetMap
          </figcaption>
        </figure>
      </section>

      <nav aria-labelledby="steps" className="border-b border-line bg-wash">
        <div className="mx-auto max-w-[80rem] px-5 py-10 sm:px-10 lg:py-14">
          <h2 id="steps" className="mb-5 text-3xl font-extrabold tracking-tight">
            Plan a trip in four steps
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {STEPS.map(({ to, name, text }, i) => (
              <li key={to}>
                <PageLink
                  to={to}
                  className="group block h-full rounded-md border border-edge bg-panel p-4 transition-colors hover:border-brand hover:bg-brand hover:text-white"
                >
                  <span className="flex items-center gap-2.5 text-lg font-bold">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-base text-white group-hover:bg-white group-hover:text-brand">
                      {i + 1}
                    </span>
                    {name}
                  </span>
                  <span className="mt-1.5 block text-pretty text-muted group-hover:text-[#d3e5e9]">
                    {text}
                  </span>
                </PageLink>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">
            {planned && !planned.isExample
              ? `Steps 2 to 4 show your trip, ${planned.trip.origin.label} to ${planned.trip.destination.label}.`
              : 'Steps 2 to 4 show an example, Denver to Salt Lake City, until you plan your own trip.'}
          </p>
        </div>
      </nav>

      <section className="mx-auto max-w-[80rem] px-5 py-14 sm:px-10 lg:py-20">
        <h2 className="text-3xl font-extrabold tracking-tight text-balance">
          How it picks the safest route
        </h2>
        <p className="mt-3 max-w-[65ch] text-lg text-pretty text-muted">
          Every checkpoint gets a risk level from its wind, rain and snow. The worst one counts. The
          app then prefers the route with the fewest dangerous miles, then the lowest average risk, then the
          shortest travel time.
        </p>
        <table className="mt-8 w-full max-w-[52rem] text-left">
          <thead>
            <tr className="border-b-2 border-ink">
              <th className="py-2.5 pr-3 font-bold">Risk</th>
              {THRESHOLDS.map(({ name, unit }) => (
                <th key={name} className="py-2.5 pr-3 font-bold">
                  {name} <span className="block font-normal text-muted sm:inline">{unit}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEVELS.map((level, i) => (
              <tr key={level} className="border-b border-line">
                <th className="py-3 pr-3 font-semibold">
                  <span className="flex items-center gap-2">
                    <span
                      className="size-3.5 shrink-0 rounded-sm"
                      style={{ background: LEVEL_COLOR[level] }}
                    />
                    {LEVEL_NAME[level]}
                  </span>
                </th>
                {THRESHOLDS.map(({ name, values }) => (
                  <td key={name} className="py-3 pr-3">
                    {values[i]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-5 max-w-[65ch] text-pretty">
          <strong>Load weight matters in wind.</strong> Over 30,000 lb, wind of 45 mph or more means
          No Travel. Over 40,000 lb, wind of 35–44 mph counts as Severe.
        </p>
      </section>
    </main>
  )
}
