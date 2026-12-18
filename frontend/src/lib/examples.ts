import type { Place, PlanRequest } from '../api/types'
import { tomorrowMorning } from './format'

const place = (label: string, lat: number, lon: number, timezone: string): Place => ({
  label,
  lat,
  lon,
  timezone,
})

export const EXAMPLES = [
  {
    name: 'Denver to Salt Lake City',
    origin: place('Denver, Colorado', 39.73924, -104.98486, 'America/Denver'),
    destination: place('Salt Lake City, Utah', 40.75962, -111.8868, 'America/Denver'),
  },
  {
    name: 'Dallas to Atlanta',
    origin: place('Dallas, Texas', 32.77627, -96.79686, 'America/Chicago'),
    destination: place('Atlanta, Georgia', 33.74899, -84.39026, 'America/New_York'),
  },
]

export const exampleTrip = (): PlanRequest => ({
  origin: EXAMPLES[0].origin,
  destination: EXAMPLES[0].destination,
  departure_local: tomorrowMorning(),
  load_lb: 42_000,
  interval_miles: 25,
})

/** Parts of the planner that the home page can open directly, with an example trip. */
export type Part = 'routes' | 'checkpoints' | 'heatmap'

export function partFromAddress(): Part | null {
  const show = new URLSearchParams(window.location.search).get('show')
  return show === 'routes' || show === 'checkpoints' || show === 'heatmap' ? show : null
}
