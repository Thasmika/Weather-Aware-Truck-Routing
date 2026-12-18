import type { RouteOption } from '../../api/types'
import { formatTime } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_NAME, routeLetter } from '../../lib/levels'

interface Props {
  route: RouteOption
  active: number | null
  onSelect: (index: number) => void
}

export function CheckpointTable({ route, active, onSelect }: Props) {
  return (
    <section id="checkpoints" className="mt-6 scroll-mt-4">
      <h2 className="text-lg font-bold">Checkpoints on route {routeLetter(route.rank)}</h2>
      <p className="text-sm text-muted">
        Forecast for the moment the truck arrives, in local time. Select one to see it on the map.
      </p>
      <table className="mt-2 w-full text-left text-sm">
        <thead className="text-muted">
          <tr className="border-b border-line">
            {['Mile', 'Arrives', 'Weather', 'Risk'].map((name) => (
              <th key={name} className="py-1.5 pr-2 font-semibold">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {route.checkpoints.map((point, index) => (
            <tr
              key={point.mile}
              onClick={() => onSelect(index)}
              className={`cursor-pointer border-b border-line/70 align-top ${index === active ? 'bg-wash' : 'hover:bg-wash/60'}`}
            >
              <td className="py-1.5 pr-2">
                <button
                  type="button"
                  className="font-semibold underline decoration-edge underline-offset-3"
                  aria-label={`Show mile ${Math.round(point.mile)} on the map`}
                >
                  {Math.round(point.mile)}
                </button>
              </td>
              <td className="py-1.5 pr-2 whitespace-nowrap">
                {formatTime(point.eta, point.timezone)}
              </td>
              <td className="py-1.5 pr-2">
                {Math.round(point.wind_mph)} mph
                {point.rain_in_hr >= 0.005 && <>, rain {point.rain_in_hr.toFixed(2)}</>}
                {point.snow_in_hr >= 0.05 && <>, snow {point.snow_in_hr.toFixed(1)}</>}
              </td>
              <td className="py-1.5 whitespace-nowrap">
                <span className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ background: LEVEL_COLOR[point.level] }}
                  />
                  {LEVEL_NAME[point.level]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-muted">
        Rain and snow in inches per hour. Arrival times assume non-stop driving, without rest
        breaks.
      </p>
    </section>
  )
}
