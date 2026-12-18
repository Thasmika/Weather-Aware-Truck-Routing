import { Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Plan } from '../../api/types'
import { formatDateTime } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_NAME, LEVELS } from '../../lib/levels'
import { AMOUNT_COLORS, amountStops, type HeatLayer } from './field'

const LAST_HOUR = 48
const PLAY_STEP_MS = 420
const LAYERS: { id: HeatLayer; name: string }[] = [
  { id: 'risk', name: 'Risk' },
  { id: 'wind', name: 'Wind' },
  { id: 'rain', name: 'Rain' },
  { id: 'snow', name: 'Snow' },
]

interface Props {
  plan: Plan
  timezone: string
  hour: number
  onHour: (update: (hour: number) => number) => void
  layer: HeatLayer
  onLayer: (layer: HeatLayer) => void
  autoPlay: boolean
}

export function TimeBar({ plan, timezone, hour, onHour, layer, onLayer, autoPlay }: Props) {
  const [playing, setPlaying] = useState(autoPlay)
  const running = playing && hour < LAST_HOUR
  const time = formatDateTime(Date.parse(plan.departure_at) + hour * 3_600_000, timezone)
  const offset = hour === 0 ? 'At departure' : `${hour} h after departure`

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => onHour((h) => Math.min(LAST_HOUR, h + 1)), PLAY_STEP_MS)
    return () => clearInterval(timer)
  }, [running, onHour])

  function togglePlay() {
    if (hour === LAST_HOUR) onHour(() => 0)
    setPlaying(!running)
  }

  return (
    <section
      aria-label="Forecast time and weather layer"
      className="border-t border-line bg-panel px-4 pt-3 pb-3 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="leading-tight">
          <span className="text-lg font-bold">{time}</span>{' '}
          <span className="text-sm whitespace-nowrap text-muted">{offset}</span>
        </p>
        <fieldset className="flex rounded-md border border-edge p-0.5">
          <legend className="sr-only">Weather layer</legend>
          {LAYERS.map(({ id, name }) => (
            <label
              key={id}
              className="relative cursor-pointer rounded px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-brand"
            >
              <input
                type="radio"
                name="layer"
                className="sr-only"
                checked={layer === id}
                onChange={() => onLayer(id)}
              />
              {name}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="mt-1.5 flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={running ? 'Pause forecast' : 'Play forecast'}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white hover:bg-brand-hover"
        >
          {running ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <div className="min-w-0 grow">
          <input
            type="range"
            className="slider block w-full"
            min={0}
            max={LAST_HOUR}
            step={1}
            value={hour}
            style={{ '--filled': `${(hour / LAST_HOUR) * 100}%` } as React.CSSProperties}
            aria-label="Hours after departure"
            aria-valuetext={`${offset}, ${time}`}
            onChange={(event) => {
              const next = Number(event.target.value)
              setPlaying(false)
              onHour(() => next)
            }}
          />
          <div aria-hidden className="flex justify-between px-1 text-xs text-muted">
            {[0, 12, 24, 36, 48].map((h) => (
              <span key={h}>{h} h</span>
            ))}
          </div>
        </div>
      </div>
      <Legend plan={plan} layer={layer} />
    </section>
  )
}

const UNIT = { wind: 'mph', rain: 'in/hr', snow: 'in/hr' }

function Legend({ plan, layer }: { plan: Plan; layer: HeatLayer }) {
  if (layer === 'risk') {
    return (
      <div className="mt-2 flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {LEVELS.map((level) => (
          <span key={level} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ background: LEVEL_COLOR[level] }} />
            {LEVEL_NAME[level]}
          </span>
        ))}
        <span className="text-muted">
          Shaded area: this hour. Route lines: when the truck gets there.
        </span>
      </div>
    )
  }
  const stops = amountStops(layer, plan.rules).slice(0, -1)
  return (
    <div className="mt-2 flex min-h-9 items-center gap-3 text-sm">
      <span className="text-muted">{UNIT[layer]}</span>
      <div className="flex">
        {stops.map((stop, i) => (
          <span key={stop} className="w-12">
            <span
              className="block h-3"
              style={{
                background: `linear-gradient(to right, ${AMOUNT_COLORS[i]}, ${AMOUNT_COLORS[i + 1]})`,
              }}
            />
            <span className="text-xs">
              {stop}
              {i === stops.length - 1 && '+'}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}
