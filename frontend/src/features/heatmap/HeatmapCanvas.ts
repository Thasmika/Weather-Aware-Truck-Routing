import type { Heatmap, RouteOption, Rules } from '../../api/types'
import { buildField, type Field, fieldSize, type HeatLayer, paint, toPixel } from './field'

/** [share of the corridor width, opacity]. Widest first, so the edge fades out. */
const EDGE = [
  [1, 70],
  [0.93, 130],
  [0.86, 190],
  [0.79, 255],
]

function corridorMask(heatmap: Heatmap, routes: RouteOption[]): Uint8Array {
  const size = fieldSize(heatmap)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.lineCap = 'round'
  const pixelsPerDegree = size.width / (size.bounds[2] - size.bounds[0])

  for (const [share, gray] of EDGE) {
    context.strokeStyle = `rgb(${gray} ${gray} ${gray})`
    for (const { line } of routes) {
      for (let i = 1; i < line.coordinates.length; i++) {
        const [a, b] = [line.coordinates[i - 1], line.coordinates[i]]
        // A mile covers more pixels further north, so width is set piece by piece.
        const milesPerDegree = 69 * Math.cos((b[1] * Math.PI) / 180)
        context.lineWidth = (2 * heatmap.radius_miles * share * pixelsPerDegree) / milesPerDegree
        context.beginPath()
        context.moveTo(...toPixel(size, a))
        context.lineTo(...toPixel(size, b))
        context.stroke()
      }
    }
  }
  const { data } = context.getImageData(0, 0, size.width, size.height)
  return Uint8Array.from({ length: size.width * size.height }, (_, i) => data[i * 4])
}

/** The weather picture that MapLibre lays over the map. */
export class HeatmapCanvas {
  readonly canvas = document.createElement('canvas')
  readonly field: Field
  private readonly context: CanvasRenderingContext2D
  private readonly image: ImageData
  private readonly heatmap: Heatmap
  private readonly rules: Rules

  constructor(heatmap: Heatmap, rules: Rules, routes: RouteOption[]) {
    this.heatmap = heatmap
    this.rules = rules
    this.field = buildField(heatmap, corridorMask(heatmap, routes))
    this.canvas.width = this.field.width
    this.canvas.height = this.field.height
    this.context = this.canvas.getContext('2d')!
    this.image = this.context.createImageData(this.field.width, this.field.height)
  }

  draw(layer: HeatLayer, hour: number) {
    paint(this.field, this.heatmap, this.rules, layer, hour, this.image.data)
    this.context.putImageData(this.image, 0, 0)
  }
}
