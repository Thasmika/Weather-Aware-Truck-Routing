import type { Checkpoint, Level, LngLat, RouteLine } from '../api/types'

/** Position along the line where the running total `values` reaches `at`. */
export function positionAt(line: RouteLine, values: number[], at: number): LngLat {
  const last = values.length - 1
  if (at <= values[0]) return line.coordinates[0]
  if (at >= values[last]) return line.coordinates[last]
  let low = 0
  let high = last
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (values[middle] <= at) low = middle
    else high = middle
  }
  const part = (at - values[low]) / (values[high] - values[low])
  const [a, b] = [line.coordinates[low], line.coordinates[high]]
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]
}

export function sliceLine(line: RouteLine, from: number, to: number): LngLat[] {
  const inside = line.coordinates.filter((_, i) => line.miles[i] > from && line.miles[i] < to)
  return [positionAt(line, line.miles, from), ...inside, positionAt(line, line.miles, to)]
}

export interface Stretch {
  level: Level
  from: number
  to: number
}

/** The road each checkpoint represents, with neighbours at the same level joined. */
export function riskStretches(checkpoints: Checkpoint[]): Stretch[] {
  const stretches: Stretch[] = []
  let mile = 0
  for (const checkpoint of checkpoints) {
    const to = mile + checkpoint.represented_miles
    const previous = stretches.at(-1)
    if (previous?.level === checkpoint.level) previous.to = to
    else stretches.push({ level: checkpoint.level, from: mile, to })
    mile = to
  }
  return stretches
}
