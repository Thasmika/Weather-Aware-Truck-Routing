import { describe, expect, it } from 'vitest'
import type { Heatmap, Rules } from '../../api/types'
import { buildField, classify, fieldSize, paint, toPixel } from './field'

const RULES: Rules = {
  levels: ['low', 'moderate', 'high', 'severe', 'no_travel'],
  scales: {
    wind: { bounds: [25, 35, 45, 55], last_bound_inclusive: true },
    rain: { bounds: [0.1, 0.25, 0.5, 1], last_bound_inclusive: false },
    snow: { bounds: [0.5, 1, 2, 3], last_bound_inclusive: false },
  },
  wind_level_with_load: [0, 1, 3, 4, 4], // Over 40,000 lb
}

function heatmap(wind: number[][]): Heatmap {
  const points: [number, number][] = []
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) points.push([-105 + col * 0.4, 38 + row * 0.3])
  }
  const still = wind.map(() => points.map(() => 0))
  return {
    points,
    spacing_miles: 21,
    radius_miles: 25,
    wind: wind.map(([value]) => points.map(() => value)),
    rain: still,
    snow: still,
  }
}

function build(map: Heatmap) {
  const { width, height } = fieldSize(map)
  const field = buildField(map, new Uint8Array(width * height).fill(255))
  return { field, out: new Uint8ClampedArray(width * height * 4) }
}

const centre = (field: { width: number; height: number }) =>
  (Math.floor(field.height / 2) * field.width + Math.floor(field.width / 2)) * 4

describe('classify', () => {
  it('matches the backend at every edge', () => {
    const { wind, rain, snow } = RULES.scales
    expect([24.9, 25, 35, 45, 54.9, 55].map((v) => classify(v, wind))).toEqual([0, 1, 2, 3, 3, 4])
    expect([0.09, 0.1, 0.25, 0.5, 1, 1.01].map((v) => classify(v, rain))).toEqual([0, 1, 2, 3, 3, 4])
    expect([0.4, 0.5, 1, 2, 3, 3.1].map((v) => classify(v, snow))).toEqual([0, 1, 2, 3, 3, 4])
  })
})

describe('field', () => {
  it('gives every pixel weights that add up to 1', () => {
    const { field } = build(heatmap([[10]]))
    const per = field.weights.length / field.pixels.length
    for (let s = 0; s < field.pixels.length; s += 97) {
      if (!field.opacity[s]) continue
      const total = field.weights.slice(s * per, (s + 1) * per).reduce((a, b) => a + b, 0)
      expect(total).toBeCloseTo(1, 4)
    }
  })

  it('puts map corners at picture corners', () => {
    const size = fieldSize(heatmap([[10]]))
    const [west, south, east, north] = size.bounds
    expect(toPixel(size, [west, north])).toEqual([0, 0])
    const [x, y] = toPixel(size, [east, south])
    expect(x).toBeCloseTo(size.width)
    expect(y).toBeCloseTo(size.height)
  })

  it('applies the load rule to the risk colour', () => {
    const map = heatmap([[38]])
    const { field, out } = build(map)
    paint(field, map, RULES, 'risk', 0, out)
    expect([...out.slice(centre(field), centre(field) + 3)]).toEqual([0xcf, 0x20, 0x30]) // Severe
  })

  it('blends weather between hours', () => {
    const map = heatmap([[0], [60]]) // 30 mph at half past, which is Moderate
    const { field, out } = build(map)
    paint(field, map, RULES, 'risk', 0.5, out)
    expect([...out.slice(centre(field), centre(field) + 3)]).toEqual([0xe0, 0xab, 0x00])
  })

  it('leaves pixels outside the corridor clear', () => {
    const map = heatmap([[60]])
    const { width, height } = fieldSize(map)
    const mask = new Uint8Array(width * height)
    mask[5] = 255
    const out = new Uint8ClampedArray(width * height * 4)
    paint(buildField(map, mask), map, RULES, 'wind', 0, out)
    expect(out.slice(6 * 4).every((v) => v === 0)).toBe(true)
  })
})
