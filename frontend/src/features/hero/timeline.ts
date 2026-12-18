/** What the home page's live map shows at a moment of its animation. */

export const DRAW_MS = 1200
export const TRUCK_LOOP_MS = 14_000
const START_BEARING = -20
/** The camera swings this far either side of its start, and back, so the trip stays in view. */
const BEARING_SWING_DEG = 18
const BEARING_PERIOD_MS = 40_000
const HOURS_PER_S = 2
const FORECAST_HOURS = 48

export interface HeroFrame {
  /** Miles of each route drawn so far, in draw order. */
  drawnMiles: number[]
  /** Where the truck is on the first route. */
  truckMile: number
  bearing: number
  /** Forecast hour shown by the heatmap. */
  hour: number
}

/** Routes draw one after another; then the truck drives the first one, over and over. */
export function heroFrame(ms: number, routeMiles: number[], still: boolean): HeroFrame {
  if (still) return { drawnMiles: [...routeMiles], truckMile: 0, bearing: START_BEARING, hour: 0 }

  const drawnMiles = routeMiles.map((miles, i) => {
    const part = Math.min(1, Math.max(0, (ms - i * DRAW_MS) / DRAW_MS))
    return miles * part
  })
  const driving = Math.max(0, ms - routeMiles.length * DRAW_MS)
  return {
    drawnMiles,
    truckMile: ((routeMiles[0] ?? 0) * (driving % TRUCK_LOOP_MS)) / TRUCK_LOOP_MS,
    bearing: START_BEARING + BEARING_SWING_DEG * Math.sin((2 * Math.PI * ms) / BEARING_PERIOD_MS),
    hour: ((ms / 1000) * HOURS_PER_S) % FORECAST_HOURS,
  }
}

/** Screen pixels the road must run the other way before the truck turns round. */
const TURN_ROUND_PX = 20

/**
 * Whether the truck, drawn facing right, should face left. `dx` is how far the road ahead runs
 * across the screen. Small wiggles keep the current facing, so the truck does not flicker.
 */
export function truckFacesLeft(dx: number, facingLeft: boolean): boolean {
  if (dx <= -TURN_ROUND_PX) return true
  if (dx >= TURN_ROUND_PX) return false
  return facingLeft
}
