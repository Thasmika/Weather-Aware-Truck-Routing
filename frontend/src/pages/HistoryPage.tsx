import { ArrowRight, History, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PlannedTrip } from '../api/types'
import { clearTrips, deleteTrip, listTrips, type SavedTrip } from '../features/history/store'
import { NavBar } from '../features/nav/NavBar'
import { RiskStrip } from '../features/routes/RouteList'
import { formatDateTime, formatDuration, formatMiles } from '../lib/format'
import { routeLetter } from '../lib/levels'
import { PageLink } from '../lib/PageLink'

type Loaded = { state: 'loading' } | { state: 'ready'; trips: SavedTrip[] } | { state: 'failed' }

const plannedAt = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** The trips planned in this browser, newest first, to open again or delete. */
export default function HistoryPage({ onOpen }: { onOpen: (planned: PlannedTrip) => void }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [confirming, setConfirming] = useState(false)

  const reload = () =>
    listTrips().then(
      (trips) => setLoaded({ state: 'ready', trips }),
      () => setLoaded({ state: 'failed' }),
    )
  useEffect(() => {
    void reload()
  }, [])

  const trips = loaded.state === 'ready' ? loaded.trips : []

  return (
    <div className="min-h-full bg-wash">
      <NavBar />
      <main className="px-5 py-10 sm:px-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">History</h1>
            <p className="mt-2 max-w-[60ch] text-pretty text-muted">
              Trips you planned, as they were when you planned them. The newest 20 are kept in this
              browser, on this device only.
            </p>
          </div>
          {trips.length > 0 &&
            (confirming ? (
              <div className="flex items-center gap-2" role="group" aria-label="Clear all trips">
                <span className="font-semibold">
                  Delete all {trips.length} {trips.length === 1 ? 'trip' : 'trips'}?
                </span>
                <button
                  type="button"
                  className="rounded-md bg-danger px-3 py-1.5 font-semibold text-white hover:opacity-90"
                  onClick={async () => {
                    await clearTrips()
                    setConfirming(false)
                    await reload()
                  }}
                >
                  Yes, delete all
                </button>
                <button
                  type="button"
                  className="rounded-md border border-edge px-3 py-1.5 font-semibold hover:bg-panel"
                  onClick={() => setConfirming(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="rounded-md border border-edge bg-panel px-3 py-1.5 font-semibold hover:border-danger hover:text-danger"
                onClick={() => setConfirming(true)}
              >
                Clear all
              </button>
            ))}
        </div>

        {loaded.state === 'failed' && (
          <p role="alert" className="mt-8 rounded-md border border-danger bg-panel p-4">
            History is not available in this browser, for example in some private windows.
          </p>
        )}

        {loaded.state === 'ready' && trips.length === 0 && (
          <div className="mt-8 grid place-items-center rounded-xl border border-dashed border-edge bg-panel px-6 py-14 text-center">
            <History size={36} className="text-muted" aria-hidden />
            <p className="mt-3 text-xl font-bold">No past trips yet</p>
            <p className="mt-1 text-muted">
              Trips you plan will show here, so you can open them again.
            </p>
            <PageLink
              to="/plan"
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-md bg-brand px-5 font-bold text-white hover:bg-brand-hover"
            >
              Plan a trip
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden />
            </PageLink>
          </div>
        )}

        {trips.length > 0 && (
          <ul aria-label="Past trips" className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {trips.map((saved) => (
              <TripCard
                key={saved.id}
                saved={saved}
                onOpen={() =>
                  onOpen({
                    trip: saved.trip,
                    plan: saved.plan,
                    isExample: false,
                    savedAt: saved.savedAt,
                  })
                }
                onDelete={async () => {
                  await deleteTrip(saved.id)
                  await reload()
                }}
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

interface CardProps {
  saved: SavedTrip
  onOpen: () => void
  onDelete: () => void
}

function TripCard({ saved: { trip, plan, savedAt }, onOpen, onDelete }: CardProps) {
  const name = `${trip.origin.label} to ${trip.destination.label}`
  const best = plan.routes.find((r) => r.id === plan.recommendation.route_id) ?? plan.routes[0]
  return (
    <li className="flex flex-col rounded-xl border border-line bg-panel p-5 shadow-[0_10px_30px_-18px_rgb(16_39_45/0.4)]">
      <p className="text-sm text-muted">Planned {plannedAt.format(savedAt)}</p>
      <h2 className="mt-1 text-lg leading-snug font-extrabold">{name}</h2>
      <p className="mt-1 text-sm text-muted">
        Departs {formatDateTime(plan.departure_at, trip.origin.timezone)},{' '}
        {trip.load_lb.toLocaleString('en-US')} lb, every {trip.interval_miles} mi
      </p>

      <div className="mt-4 rounded-lg bg-wash p-3">
        {plan.recommendation.safe ? (
          <p className="font-bold">
            Take route {routeLetter(best.rank)}
            <span className="font-normal text-muted">
              {` – ${formatDuration(best.duration_seconds)}, ${formatMiles(best.distance_miles)}`}
            </span>
          </p>
        ) : (
          <p className="font-bold text-danger">No safe route</p>
        )}
        <RiskStrip route={best} />
        <p className="mt-1.5 text-xs text-muted">
          {plan.routes.length} {plan.routes.length === 1 ? 'route' : 'routes'} compared
        </p>
      </div>

      <div className="mt-4 flex gap-2 pt-1">
        <PageLink
          to="/plan?show=routes"
          onClick={onOpen}
          aria-label={`Open ${name}`}
          className="inline-flex h-10 grow items-center justify-center gap-1.5 rounded-md bg-brand px-4 font-bold text-white hover:bg-brand-hover"
        >
          Open
          <ArrowRight size={17} strokeWidth={2.5} aria-hidden />
        </PageLink>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${name}`}
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-edge px-3 font-semibold hover:border-danger hover:text-danger"
        >
          <Trash2 size={16} aria-hidden />
          Delete
        </button>
      </div>
    </li>
  )
}
