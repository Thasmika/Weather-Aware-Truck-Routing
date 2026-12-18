/**
 * Turns weather at scattered grid points into pixels.
 *
 * `buildField` does the expensive part once per trip: which grid points affect each
 * pixel, and by how much. `paint` then only multiplies and looks up colours, so moving
 * the slider stays fast.
 */
import type { Heatmap, LngLat, Rules, Variable } from '../../api/types'
import { LEVEL_COLOR, LEVELS } from '../../lib/levels'

export type HeatLayer = 'risk' | Variable
type Rgb = [number, number, number]

const MAX_PIXELS_PER_SIDE = 720
const MAX_NEIGHBOURS = 14
/** How far a grid point reaches, in grid steps. Above 0.71 every pixel has a neighbour. */
const REACH = 1.7
const MILES_PER_DEGREE = 69

export interface Field {
  width: number
  height: number
  /** [west, south, east, north] in degrees. */
  bounds: [number, number, number, number]
  /** Which pixels are inside the corridor, and the mask opacity (0-255) there. */
  pixels: Uint32Array
  opacity: Uint8Array
  neighbours: Uint16Array
  weights: Float32Array
}

/** The map is Mercator, so rows must be spaced the same way to line up with the roads. */
const mercatorY = (lat: number) =>
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI)

export function fieldSize(heatmap: Heatmap) {
  const pad = heatmap.spacing_miles / MILES_PER_DEGREE
  const lons = heatmap.points.map((p) => p[0])
  const lats = heatmap.points.map((p) => p[1])
  const bounds: Field['bounds'] = [
    Math.min(...lons) - pad,
    Math.min(...lats) - pad,
    Math.max(...lons) + pad,
    Math.max(...lats) + pad,
  ]
  const spanX = bounds[2] - bounds[0]
  const spanY = mercatorY(bounds[3]) - mercatorY(bounds[1])
  const scale = MAX_PIXELS_PER_SIDE / Math.max(spanX, spanY)
  return {
    bounds,
    width: Math.max(2, Math.round(spanX * scale)),
    height: Math.max(2, Math.round(spanY * scale)),
  }
}

export function toPixel(
  { bounds, width, height }: Pick<Field, 'bounds' | 'width' | 'height'>,
  [lon, lat]: LngLat,
): [number, number] {
  const top = mercatorY(bounds[3])
  return [
    ((lon - bounds[0]) / (bounds[2] - bounds[0])) * width,
    ((top - mercatorY(lat)) / (top - mercatorY(bounds[1]))) * height,
  ]
}

/** `mask` holds one opacity per pixel; 0 is outside the corridor. */
export function buildField(heatmap: Heatmap, mask: Uint8Array): Field {
  const size = fieldSize(heatmap)
  const { width, height } = size
  const degreesPerPixel = (size.bounds[2] - size.bounds[0]) / width

  // Give each inside pixel a slot.
  const slot = new Int32Array(width * height).fill(-1)
  let count = 0
  for (let i = 0; i < mask.length; i++) if (mask[i]) slot[i] = count++
  const pixels = new Uint32Array(count)
  const opacity = new Uint8Array(count)
  for (let i = 0; i < mask.length; i++) {
    if (slot[i] < 0) continue
    pixels[slot[i]] = i
    opacity[slot[i]] = mask[i]
  }

  const neighbours = new Uint16Array(count * MAX_NEIGHBOURS)
  const weights = new Float32Array(count * MAX_NEIGHBOURS)
  const used = new Uint8Array(count)
  const totals = new Float32Array(count)

  heatmap.points.forEach((point, index) => {
    const [x, y] = toPixel(size, point)
    const milesPerPixel = degreesPerPixel * MILES_PER_DEGREE * Math.cos((point[1] * Math.PI) / 180)
    const radius = (heatmap.spacing_miles * REACH) / milesPerPixel
    const bottom = Math.min(height - 1, y + radius)
    const right = Math.min(width - 1, x + radius)
    for (let py = Math.max(0, Math.ceil(y - radius)); py <= bottom; py++) {
      for (let px = Math.max(0, Math.ceil(x - radius)); px <= right; px++) {
        const s = slot[py * width + px]
        if (s < 0 || used[s] === MAX_NEIGHBOURS) continue
        const near = 1 - ((px - x) ** 2 + (py - y) ** 2) / (radius * radius)
        if (near <= 0) continue
        const weight = near ** 3
        neighbours[s * MAX_NEIGHBOURS + used[s]] = index
        weights[s * MAX_NEIGHBOURS + used[s]] = weight
        totals[s] += weight
        used[s]++
      }
    }
  })
  for (let s = 0; s < count; s++) {
    if (!totals[s]) {
      opacity[s] = 0 // No forecast nearby: leave it blank instead of guessing.
      continue
    }
    for (let n = 0; n < used[s]; n++) weights[s * MAX_NEIGHBOURS + n] /= totals[s]
  }
  return { ...size, pixels, opacity, neighbours, weights }
}

/** Values at an hour that may fall between two frames. */
function frameAt(frames: number[][], hour: number): Float32Array {
  const before = Math.min(Math.floor(hour), frames.length - 1)
  const after = Math.min(before + 1, frames.length - 1)
  const part = hour - before
  return Float32Array.from(frames[before], (v, i) => v + (frames[after][i] - v) * part)
}

function sample(field: Field, values: Float32Array, s: number): number {
  let total = 0
  const start = s * MAX_NEIGHBOURS
  for (let n = start; n < start + MAX_NEIGHBOURS; n++) {
    const weight = field.weights[n]
    if (weight === 0) break
    total += weight * values[field.neighbours[n]]
  }
  return total
}

export function classify(value: number, scale: Rules['scales'][Variable]): number {
  const last = scale.bounds.length - 1
  if (value > scale.bounds[last] || (scale.last_bound_inclusive && value === scale.bounds[last])) {
    return scale.bounds.length
  }
  let level = 0
  while (level < last && value >= scale.bounds[level]) level++
  return level
}

const hex = (color: string) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Rgb

const RISK_RGB = LEVELS.map((level) => hex(LEVEL_COLOR[level]))

/** Amount colours. They change at the risk thresholds, so the legend can name them. */
export const AMOUNT_COLORS = ['#d7ecf2', '#8cc8dc', '#4a94c8', '#3a5cb0', '#3d2c86', '#2a0f4d']

export const amountStops = (variable: Variable, rules: Rules) => {
  const { bounds } = rules.scales[variable]
  return [0, ...bounds, bounds[bounds.length - 1] * 1.3]
}

const STEPS = 256
function amountTable(stops: number[]): { max: number; colors: Uint8Array } {
  const max = stops[stops.length - 1]
  const colors = new Uint8Array(STEPS * 3)
  const rgb = AMOUNT_COLORS.map(hex)
  for (let i = 0; i < STEPS; i++) {
    const value = (i / (STEPS - 1)) * max
    let k = 0
    while (k < stops.length - 2 && value > stops[k + 1]) k++
    const part = (value - stops[k]) / (stops[k + 1] - stops[k])
    for (let c = 0; c < 3; c++) colors[i * 3 + c] = rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * part
  }
  return { max, colors }
}

/** Writes one moment of weather into `out` (RGBA). Pixels outside the corridor stay clear. */
export function paint(
  field: Field,
  heatmap: Heatmap,
  rules: Rules,
  layer: HeatLayer,
  hour: number,
  out: Uint8ClampedArray,
): void {
  if (layer !== 'risk') {
    const values = frameAt(heatmap[layer], hour)
    const { max, colors } = amountTable(amountStops(layer, rules))
    for (let s = 0; s < field.pixels.length; s++) {
      const step = Math.min(STEPS - 1, Math.round((sample(field, values, s) / max) * (STEPS - 1)))
      const p = field.pixels[s] * 4
      out[p] = colors[step * 3]
      out[p + 1] = colors[step * 3 + 1]
      out[p + 2] = colors[step * 3 + 2]
      out[p + 3] = field.opacity[s] * 0.8
    }
    return
  }

  const wind = frameAt(heatmap.wind, hour)
  const rain = frameAt(heatmap.rain, hour)
  const snow = frameAt(heatmap.snow, hour)
  const { scales } = rules
  for (let s = 0; s < field.pixels.length; s++) {
    const w = sample(field, wind, s)
    const r = sample(field, rain, s)
    const n = sample(field, snow, s)
    const level = Math.max(
      rules.wind_level_with_load[classify(w, scales.wind)],
      classify(r, scales.rain),
      classify(n, scales.snow),
    )
    // Low covers everything from calm to almost Moderate, so it gets stronger on the way up.
    const nearModerate = Math.max(
      w / scales.wind.bounds[0],
      r / scales.rain.bounds[0],
      n / scales.snow.bounds[0],
    )
    const p = field.pixels[s] * 4
    out[p] = RISK_RGB[level][0]
    out[p + 1] = RISK_RGB[level][1]
    out[p + 2] = RISK_RGB[level][2]
    out[p + 3] = field.opacity[s] * (level > 0 ? 0.75 : 0.2 + 0.35 * nearModerate)
  }
}
