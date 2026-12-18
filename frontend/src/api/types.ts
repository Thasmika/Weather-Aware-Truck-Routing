export type Level = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export type LngLat = [number, number]

export interface Place {
  label: string
  lat: number
  lon: number
  timezone: string
}

export interface PlanRequest {
  origin: Place
  destination: Place
  departure_local: string
  load_lb: number
  interval_miles: 10 | 25 | 50
}

export interface Checkpoint {
  mile: number
  lat: number
  lon: number
  eta: string
  timezone: string
  wind_mph: number
  gust_mph: number
  rain_in_hr: number
  snow_in_hr: number
  level: Level
  reason: string
  represented_miles: number
}

/** Route geometry with running totals for each point. */
export interface RouteLine {
  coordinates: LngLat[]
  miles: number[]
  seconds: number[]
}

export interface RouteOption {
  id: string
  rank: number
  safe: boolean
  distance_miles: number
  duration_seconds: number
  arrival_at: string
  arrival_timezone: string
  average_risk: number
  worst_level: Level
  miles_by_level: Record<Level, number>
  line: RouteLine
  checkpoints: Checkpoint[]
}

export type Variable = 'wind' | 'rain' | 'snow'

export interface Heatmap extends Record<Variable, number[][]> {
  points: LngLat[]
  spacing_miles: number
  radius_miles: number
}

export interface Rules {
  levels: Level[]
  scales: Record<Variable, { bounds: number[]; last_bound_inclusive: boolean }>
  wind_level_with_load: number[]
}

export interface Plan {
  departure_at: string
  recommendation: { route_id: string; safe: boolean; reason: string }
  routes: RouteOption[]
  heatmap: Heatmap
  rules: Rules
  notices: string[]
}

/** A planned trip. Kept together, so the summary always matches the results. */
export interface PlannedTrip {
  trip: PlanRequest
  plan: Plan
  isExample: boolean
  /** Set when opened from History: when it was planned, in milliseconds since 1970. */
  savedAt?: number
}
