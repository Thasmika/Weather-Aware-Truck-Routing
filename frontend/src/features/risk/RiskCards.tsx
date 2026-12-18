import { Weight } from 'lucide-react'
import { LEVEL_COLOR, LEVEL_NAME, LEVELS } from '../../lib/levels'
import { tiltHandlers } from '../../lib/useTilt'
import { useReveal } from '../../lib/useReveal'

const THRESHOLDS = [
  { name: 'Wind', unit: 'mph', values: ['Under 25', '25–34', '35–44', '45–54', '55 or more'] },
  {
    name: 'Rain',
    unit: 'in/hr',
    values: ['Under 0.10', '0.10–0.25', '0.25–0.50', '0.50–1.00', 'Over 1.00'],
  },
  {
    name: 'Snow',
    unit: 'in/hr',
    values: ['Under 0.5', '0.5–1.0', '1.0–2.0', '2.0–3.0', 'Over 3.0'],
  },
]

const LOAD_RULES = [
  { load: 'Over 30,000 lb', wind: 'wind of 45 mph or more', level: 'no_travel' },
  { load: 'Over 40,000 lb', wind: 'wind of 35–44 mph', level: 'severe' },
] as const

const delay = (ms: number) => ({ '--delay': `${ms}ms` }) as React.CSSProperties

/** One card per risk level with its wind, rain and snow limits, and the load rules below. */
export function RiskCards() {
  const reveal = useReveal()
  return (
    <>
      <ul aria-label="Risk levels" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {LEVELS.map((level, i) => (
          <li key={level} ref={reveal} className="reveal" style={delay(i * 90)}>
            <div
              {...tiltHandlers}
              className="tilt relative h-full rounded-xl border border-line bg-panel shadow-[0_10px_30px_-12px_rgb(16_39_45/0.35)] hover:shadow-[0_24px_40px_-14px_rgb(16_39_45/0.45)]"
            >
              <div className="h-2 rounded-t-xl" style={{ background: LEVEL_COLOR[level] }} />
              <div className="tilt-glare" aria-hidden />
              <div className="tilt-pop p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-extrabold">{LEVEL_NAME[level]}</h3>
                  <span
                    aria-hidden
                    className="text-4xl leading-none font-extrabold opacity-80"
                    style={{ color: LEVEL_COLOR[level] }}
                  >
                    {i}
                  </span>
                </div>
                <p className="text-xs text-muted">Risk score {i} of 4</p>
                <dl className="mt-3 space-y-1.5">
                  {THRESHOLDS.map(({ name, unit, values }) => (
                    <div key={name} className="flex items-baseline justify-between gap-2">
                      <dt className="text-sm text-muted">{name}</dt>
                      <dd className="text-right font-semibold">
                        {values[i]} <span className="text-xs font-normal text-muted">{unit}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div ref={reveal} className="reveal mt-6" style={delay(200)}>
        <div
          {...tiltHandlers}
          className="tilt relative rounded-xl bg-brand text-white shadow-[0_14px_34px_-14px_rgb(6_63_76/0.6)]"
        >
          <div className="tilt-glare" aria-hidden />
          <div className="tilt-pop flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-6">
            <div className="flex shrink-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-brand">
                <Weight size={22} strokeWidth={2.5} aria-hidden />
              </span>
              <h3 className="text-lg font-extrabold lg:whitespace-nowrap">
                Load weight matters in wind
              </h3>
            </div>
            <ul className="grid gap-2 sm:ml-auto sm:grid-cols-2 sm:gap-4">
              {LOAD_RULES.map(({ load, wind, level }) => (
                <li key={load} className="rounded-lg bg-white/10 px-3.5 py-2.5">
                  <span className="font-bold">{load}</span>
                  <span className="text-[#d3e5e9]">, {wind} counts as </span>
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <span
                      className="size-2.5 rounded-sm"
                      style={{ background: LEVEL_COLOR[level] }}
                      aria-hidden
                    />
                    {LEVEL_NAME[level]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  )
}
