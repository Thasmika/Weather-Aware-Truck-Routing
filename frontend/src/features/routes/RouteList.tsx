import { CircleCheck, TriangleAlert } from 'lucide-react'
import type { Plan, RouteOption } from '../../api/types'
import { formatDuration, formatMiles, formatTime } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_NAME, LEVELS, routeLetter } from '../../lib/levels'
import { riskStretches } from '../../lib/line'

interface Props {
  plan: Plan
  selectedId: string
  onSelect: (id: string) => void
}

export function RouteList({ plan, selectedId, onSelect }: Props) {
  const { safe, reason } = plan.recommendation
  return (
    <section id="routes" aria-label="Route options" className="scroll-mt-4">
      <div className={`rounded-lg p-4 text-white ${safe ? 'bg-brand' : 'bg-no-travel'}`}>
        <h2 className="flex items-center gap-2 text-lg leading-tight font-bold">
          {safe ? <CircleCheck size={20} /> : <TriangleAlert size={20} />}
          {safe ? 'Take route A' : 'No safe route at this departure time'}
        </h2>
        <p className="mt-1.5 text-pretty">
          {safe
            ? reason
            : 'Every route has No Travel weather. Try another departure time. Route A is the least risky.'}
        </p>
      </div>
      {plan.notices.map((notice) => (
        <p key={notice} className="mt-2 rounded-md bg-wash px-3 py-2 text-sm">
          {notice}
        </p>
      ))}

      <div
        role="radiogroup"
        aria-label="Choose a route"
        className="mt-4 divide-y divide-line border-y border-line"
      >
        {plan.routes.map((route) => (
          <RouteRow
            key={route.id}
            route={route}
            tag={route.rank > 1 ? null : safe ? 'Recommended' : 'Least risky'}
            selected={route.id === selectedId}
            onSelect={() => onSelect(route.id)}
          />
        ))}
      </div>
    </section>
  )
}

interface RowProps {
  route: RouteOption
  tag: string | null
  selected: boolean
  onSelect: () => void
}

function RouteRow({ route, tag, selected, onSelect }: RowProps) {
  const letter = routeLetter(route.rank)
  const risky = LEVELS.slice(1).filter((level) => route.miles_by_level[level] > 0)
  return (
    <label
      className={`relative block cursor-pointer px-3 py-3.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand ${selected ? 'bg-wash' : 'hover:bg-wash/60'}`}
    >
      <input
        type="radio"
        name="route"
        className="sr-only"
        checked={selected}
        onChange={onSelect}
        aria-label={`Route ${letter}`}
      />
      <span className="flex items-center gap-3">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full border font-bold ${selected ? 'border-brand bg-brand text-white' : 'border-edge'}`}
        >
          {letter}
        </span>
        <span className="grow leading-tight">
          <span className="text-xl font-bold">{formatDuration(route.duration_seconds)}</span>{' '}
          <span className="ml-1 text-muted">{formatMiles(route.distance_miles)}</span>
        </span>
        {tag && <span className="text-sm font-bold text-brand">{tag}</span>}
      </span>

      <RiskStrip route={route} />

      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-sm font-semibold">
        {risky.length === 0 && 'Low risk all the way'}
        {risky.toReversed().map((level) => (
          <span key={level} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: LEVEL_COLOR[level] }} />
            {Math.max(1, Math.round(route.miles_by_level[level]))} mi {LEVEL_NAME[level]}
          </span>
        ))}
      </span>
      <span className="mt-0.5 block text-sm text-muted">
        Average risk {route.average_risk.toFixed(2)} of 4. Arrives{' '}
        {formatTime(route.arrival_at, route.arrival_timezone)}
      </span>
    </label>
  )
}

/** The route laid out straight, start to finish, coloured by risk. */
export function RiskStrip({ route }: { route: RouteOption }) {
  return (
    <span aria-hidden className="mt-3 flex h-2.5 gap-px overflow-hidden rounded-sm">
      {riskStretches(route.checkpoints).map((s) => (
        <span
          key={s.from}
          title={`Mile ${Math.round(s.from)} to ${Math.round(s.to)}: ${LEVEL_NAME[s.level]}`}
          className="min-w-0.5 basis-0"
          style={{ flexGrow: s.to - s.from, background: LEVEL_COLOR[s.level] }}
        />
      ))}
    </span>
  )
}
