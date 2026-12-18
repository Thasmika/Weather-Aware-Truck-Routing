import { ArrowRight } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { PlannedTrip } from '../api/types'
import routeMap from '../assets/route-map.jpg'
import { NavBar } from '../features/nav/NavBar'
import { RiskCards } from '../features/risk/RiskCards'
import { PageLink } from '../lib/PageLink'
import { useReveal } from '../lib/useReveal'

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

const HeroMap = lazy(() => import('../features/hero/HeroMap'))

/** Starts the live map once the page has painted, so the picture and text come first. */
function useAfterFirstPaint() {
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    const done = () => setPainted(true)
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(done, { timeout: 600 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(done, 200)
    return () => clearTimeout(id)
  }, [])
  return painted
}

export default function HomePage({ planned }: { planned: PlannedTrip | null }) {
  const painted = useAfterFirstPaint()
  const [mapShown, setMapShown] = useState(false)
  const reveal = useReveal()
  const delay = (ms: number) => ({ '--delay': `${ms}ms` }) as React.CSSProperties
  return (
    <>
      <NavBar sticky />
      <main className="pt-14">
        <section className="@container overflow-hidden bg-brand text-white lg:grid lg:min-h-[calc(86svh-3.5rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch">
          <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:py-16 lg:pr-12 lg:pl-[max(2.5rem,calc((100cqw-80rem)/2+2.5rem))]">
            <p className="enter inline-flex items-center gap-2.5 self-start rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-semibold sm:px-4 sm:text-base">
              <span className="live-dot size-2.5 rounded-full bg-low" aria-hidden />
              Welcome to Weather-Aware Truck Routing
            </p>
            <h1
              style={delay(100)}
              className="enter mt-6 text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-5xl xl:text-6xl"
            >
              Know the weather ahead before you drive into it
            </h1>
            <p
              style={delay(220)}
              className="enter mt-5 max-w-[34rem] text-lg text-pretty text-[#d3e5e9]"
            >
              Enter your trip and load. See three truck routes, checked against the forecast for the
              time you reach each point, and which one is safest.
            </p>
            <PageLink
              to="/plan"
              style={delay(340)}
              className="enter mt-8 inline-flex h-14 items-center gap-2.5 self-start rounded-md bg-white px-7 text-xl font-bold text-brand transition-colors hover:bg-[#d9ecef] focus-visible:outline-white"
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
            {painted && (
              <div
                className={`absolute inset-0 bg-wash transition-opacity duration-700 ${mapShown ? 'opacity-100' : 'opacity-0'}`}
              >
                <Suspense fallback={null}>
                  <HeroMap onReady={() => setMapShown(true)} />
                </Suspense>
              </div>
            )}
            <figcaption className="absolute right-0 bottom-0 bg-white/90 px-2 py-1 text-xs text-ink">
              Example trip. Weather: Open-Meteo. Map: OpenFreeMap © OpenMapTiles, data from
              OpenStreetMap. Terrain: AWS Terrain Tiles
            </figcaption>
          </figure>
        </section>

        <nav aria-labelledby="steps" className="border-b border-line bg-wash">
          <div className="mx-auto max-w-[80rem] px-5 py-10 sm:px-10 lg:py-14">
            <h2 id="steps" className="mb-5 scroll-mt-24 text-3xl font-extrabold tracking-tight">
              Plan a trip in four steps
            </h2>
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
              {STEPS.map(({ to, name, text }, i) => (
                <li key={to} ref={reveal} className="reveal" style={delay(i * 80)}>
                  <PageLink
                    to={to}
                    className="group block h-full rounded-md border border-edge bg-panel p-4 transition-[transform,box-shadow,background-color,border-color,color] duration-200 hover:-translate-y-1 hover:border-brand hover:bg-brand hover:text-white hover:shadow-lg"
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

        <section
          id="how-it-works"
          ref={reveal}
          className="reveal scroll-mt-14 mx-auto max-w-[80rem] px-5 py-14 sm:px-10 lg:py-20"
        >
          <h2 className="text-3xl font-extrabold tracking-tight text-balance">
            How it picks the safest route
          </h2>
          <p className="mt-3 max-w-[65ch] text-lg text-pretty text-muted">
            Every checkpoint gets a risk level from its wind, rain and snow. The worst one counts.
            The app then prefers the route with the fewest dangerous miles, then the lowest average
            risk, then the shortest travel time.
          </p>
          <RiskCards />
        </section>
      </main>
    </>
  )
}
