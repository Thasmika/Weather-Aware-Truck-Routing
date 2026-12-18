import { useMutation } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, planTrip } from '../api/client'
import type { PlannedTrip } from '../api/types'
import type { HeatLayer } from '../features/heatmap/field'
import { NavBar } from '../features/nav/NavBar'
import { TimeBar } from '../features/heatmap/TimeBar'
import { CheckpointTable } from '../features/routes/CheckpointTable'
import { RouteList } from '../features/routes/RouteList'
import { TripForm } from '../features/trip-form/TripForm'
import { exampleTrip, partFromAddress } from '../lib/examples'
import { formatDateTime } from '../lib/format'

const MapView = lazy(() => import('../features/map/MapView'))
const SAVED_AT = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } as const

interface Props {
  planned: PlannedTrip | null
  onPlanned: (planned: PlannedTrip) => void
}

export default function PlanPage({ planned, onPlanned }: Props) {
  // Set when a home page button asked for one part of the planner.
  const [part] = useState(partFromAddress)
  const [example] = useState(() => (part && !planned ? exampleTrip() : null))
  const [editing, setEditing] = useState(!planned || !part)
  const [selectedId, setSelectedId] = useState(planned?.plan.recommendation.route_id ?? null)
  const [checkpoint, setCheckpoint] = useState<number | null>(null)
  const [hour, setHour] = useState(0)
  const [layer, setLayer] = useState<HeatLayer>('risk')

  const planning = useMutation({
    mutationFn: planTrip,
    onSuccess: (plan, trip) => {
      onPlanned({ trip, plan, isExample: trip === example })
      setSelectedId(plan.recommendation.route_id)
      setCheckpoint(null)
      setHour(0)
      setEditing(false)
      window.scrollTo({ top: 0 })
    },
  })
  const plan = planned?.plan ?? null
  const trip = planned?.trip ?? null
  const selected = plan?.routes.find((r) => r.id === selectedId) ?? null
  const fieldErrors = planning.error instanceof ApiError ? planning.error.fields : {}

  const { mutate } = planning
  useEffect(() => {
    if (!example) return
    const timer = setTimeout(() => mutate(example))
    return () => clearTimeout(timer)
  }, [example, mutate])

  const isExample = planned?.isExample ?? false
  const shownPart = useRef(false)
  useEffect(() => {
    if (!plan || !part || shownPart.current) return
    shownPart.current = true // Only once: later trips start at the top.
    document.getElementById(part)?.scrollIntoView()
  }, [plan, part])

  const selectRoute = useCallback((id: string) => {
    setSelectedId(id)
    setCheckpoint(null)
  }, [])

  function showCheckpoint(index: number) {
    setCheckpoint(index)
    // On small screens the map is above the list, so bring it back into view.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      <NavBar wide />
      <div className="flex grow flex-col lg:min-h-0 lg:flex-row">
        <div
          className={`flex flex-col lg:order-2 lg:h-full lg:min-w-0 lg:grow ${plan ? 'h-[80svh]' : 'order-2 h-[45svh]'}`}
        >
          <div className="min-h-0 grow">
            <Suspense fallback={<div className="h-full bg-wash" />}>
              <MapView
                plan={plan}
                selectedId={selectedId}
                onSelect={selectRoute}
                checkpoint={checkpoint}
                onCheckpoint={setCheckpoint}
                hour={hour}
                layer={layer}
              />
            </Suspense>
          </div>
          {plan && trip && (
            <TimeBar
              plan={plan}
              timezone={trip.origin.timezone}
              hour={hour}
              onHour={setHour}
              layer={layer}
              onLayer={setLayer}
              autoPlay={part === 'heatmap'}
            />
          )}
        </div>

        <main className="border-line px-4 py-5 sm:px-5 lg:order-1 lg:h-full lg:w-[25.5rem] lg:shrink-0 lg:overflow-y-auto lg:border-r">
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight text-brand">
            Plan a trip
          </h1>

          {editing || !trip || !plan ? (
            <div className="mt-4">
              <TripForm
                initial={trip ?? example}
                pending={planning.isPending}
                serverErrors={fieldErrors}
                onSubmit={planning.mutate}
                onCancel={plan ? () => setEditing(false) : undefined}
              />
            </div>
          ) : (
            <div className="mt-3 mb-5 flex items-start justify-between gap-3">
              <p className="leading-snug">
                {isExample && <span className="block text-sm text-muted">Example trip</span>}
              {planned?.savedAt && (
                <span className="block text-sm text-muted">
                  Saved trip, planned {new Date(planned.savedAt).toLocaleString('en-US', SAVED_AT)}
                </span>
              )}
                <span className="font-semibold">
                  {trip.origin.label} to {trip.destination.label}
                </span>
                <span className="block text-sm text-muted">
                  {formatDateTime(plan.departure_at, trip.origin.timezone)},{' '}
                  {trip.load_lb.toLocaleString('en-US')} lb, every {trip.interval_miles} mi
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  planning.reset()
                  setEditing(true)
                }}
                className="shrink-0 rounded-md border border-edge px-3 py-1.5 font-semibold hover:bg-wash"
              >
                {isExample ? 'Plan your own' : 'Edit trip'}
              </button>
            </div>
          )}

          {planning.isError && Object.keys(fieldErrors).length === 0 && (
            <div role="alert" className="mt-4 rounded-md border border-danger p-3">
              <p>{planning.error.message}</p>
              <button
                type="button"
                className="mt-1 font-semibold text-danger underline underline-offset-3"
                onClick={() => planning.variables && planning.mutate(planning.variables)}
              >
                Try again
              </button>
            </div>
          )}
          {planning.isPending && <LoadingRoutes />}
          {plan && selected && !editing && (
            <>
              <RouteList plan={plan} selectedId={selected.id} onSelect={selectRoute} />
              <CheckpointTable route={selected} active={checkpoint} onSelect={showCheckpoint} />
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function LoadingRoutes() {
  return (
    <div role="status" className="mt-6">
      <p>
        Finding truck routes and checking the forecast along each one. This takes a few seconds.
      </p>
      <div aria-hidden className="mt-3 space-y-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <div className="skeleton h-6 w-2/5" />
            <div className="skeleton h-2.5 w-full" />
            <div className="skeleton h-4 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  )
}
