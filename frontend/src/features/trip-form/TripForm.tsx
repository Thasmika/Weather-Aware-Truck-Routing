import { useState } from 'react'
import type { PlanRequest } from '../../api/types'
import { EXAMPLES } from '../../lib/examples'
import { tomorrowMorning } from '../../lib/format'
import { PlaceField } from './PlaceField'

const INTERVALS = [10, 25, 50] as const
const MAX_LOAD_LB = 80_000

interface Props {
  initial: PlanRequest | null
  pending: boolean
  serverErrors: Record<string, string>
  onSubmit: (trip: PlanRequest) => void
  onCancel?: () => void
}

export function TripForm({ initial, pending, serverErrors, onSubmit, onCancel }: Props) {
  const [origin, setOrigin] = useState(initial?.origin ?? null)
  const [destination, setDestination] = useState(initial?.destination ?? null)
  const [departure, setDeparture] = useState(initial?.departure_local ?? tomorrowMorning())
  const [load, setLoad] = useState(initial ? initial.load_lb.toLocaleString('en-US') : '')
  const [interval, setInterval] = useState<PlanRequest['interval_miles']>(
    initial?.interval_miles ?? 25,
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const shown = { ...serverErrors, ...errors }

  function submit(event: React.SyntheticEvent) {
    event.preventDefault()
    const weight = Number(load.replace(/[,\s]/g, ''))
    const found: Record<string, string> = {}
    if (!origin) found.origin = 'Choose an origin from the list.'
    if (!destination) found.destination = 'Choose a destination from the list.'
    if (!departure) found.departure_local = 'Choose a departure date and time.'
    if (!Number.isInteger(weight) || weight < 1 || weight > MAX_LOAD_LB) {
      found.load_lb = `Enter a load from 1 to ${MAX_LOAD_LB.toLocaleString('en-US')} lb.`
    }
    setErrors(found)
    if (!origin || !destination || Object.keys(found).length) return
    onSubmit({
      origin,
      destination,
      departure_local: departure,
      load_lb: weight,
      interval_miles: interval,
    })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3.5">
      <PlaceField label="Origin" value={origin} onChange={setOrigin} error={shown.origin} />
      <PlaceField
        label="Destination"
        value={destination}
        onChange={setDestination}
        error={shown.destination}
      />
      {!initial && (
        <p className="text-sm text-muted">
          Or fill in an example:{' '}
          {EXAMPLES.map((example, i) => (
            <span key={example.name}>
              {i > 0 && ', '}
              <button
                type="button"
                className="font-semibold text-brand underline underline-offset-3 hover:text-brand-hover"
                onClick={() => {
                  setOrigin(example.origin)
                  setDestination(example.destination)
                  setLoad('42,000')
                  setErrors({})
                }}
              >
                {example.name}
              </button>
            </span>
          ))}
        </p>
      )}

      <div>
        <label htmlFor="departure" className="mb-1 block font-semibold">
          Departure
        </label>
        <input
          id="departure"
          type="datetime-local"
          className="field"
          value={departure}
          aria-invalid={Boolean(shown.departure_local)}
          aria-describedby="departure-help"
          onChange={(event) => setDeparture(event.target.value)}
        />
        <p
          id="departure-help"
          className={`mt-1 text-sm ${shown.departure_local ? 'text-danger' : 'text-muted'}`}
        >
          {shown.departure_local ?? 'Local time at the origin, up to 7 days ahead.'}
        </p>
      </div>

      <div>
        <label htmlFor="load" className="mb-1 block font-semibold">
          Load weight
        </label>
        <div className="relative">
          <input
            id="load"
            inputMode="numeric"
            autoComplete="off"
            className="field pr-10"
            placeholder="42,000"
            value={load}
            aria-invalid={Boolean(shown.load_lb)}
            aria-describedby="load-help"
            onChange={(event) => setLoad(event.target.value)}
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-muted">
            lb
          </span>
        </div>
        <p id="load-help" className={`mt-1 text-sm ${shown.load_lb ? 'text-danger' : 'text-muted'}`}>
          {shown.load_lb ?? 'Cargo only. Over 30,000 lb raises wind risk.'}
        </p>
      </div>

      <fieldset>
        <legend className="mb-1 font-semibold">Check the weather every</legend>
        <div className="grid grid-cols-3 rounded-md border border-edge p-0.5">
          {INTERVALS.map((miles) => (
            <label
              key={miles}
              className="relative cursor-pointer rounded py-2 text-center font-semibold text-muted hover:text-ink has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-brand"
            >
              <input
                type="radio"
                name="interval"
                className="sr-only"
                checked={interval === miles}
                onChange={() => setInterval(miles)}
              />
              {miles} mi
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={pending}
          className="h-12 grow rounded-md bg-brand text-lg font-bold text-white hover:bg-brand-hover disabled:cursor-wait disabled:opacity-75"
        >
          {pending ? 'Comparing routes…' : 'Compare routes'}
        </button>
        {onCancel && !pending && (
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-md border border-edge px-4 font-semibold hover:bg-wash"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
