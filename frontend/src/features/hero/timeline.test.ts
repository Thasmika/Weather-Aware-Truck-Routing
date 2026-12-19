import { expect, it } from 'vitest'
import type { Checkpoint, RouteOption } from '../../api/types'
import { drawnRouteFeatures } from '../map/routeLayers'
import { truckFacesLeft } from '../../lib/truck'
import { heroFrame } from './timeline'

it('draws routes one after another', () => {
  expect(heroFrame(0, [100, 200], false).drawnMiles).toEqual([0, 0])
  expect(heroFrame(600, [100, 200], false).drawnMiles).toEqual([50, 0])
  expect(heroFrame(1800, [100, 200], false).drawnMiles).toEqual([100, 100])
})

it('drives the first route only once drawing is done, and loops', () => {
  expect(heroFrame(2400, [100, 200], false).truckMile).toBe(0)
  expect(heroFrame(2400 + 7000, [100, 200], false).truckMile).toBe(50)
  expect(heroFrame(2400 + 14000 + 7000, [100, 200], false).truckMile).toBe(50)
})

it('turns the camera and loops the forecast hours', () => {
  expect(heroFrame(0, [100], false).bearing).toBe(-20)
  expect(heroFrame(10000, [100], false).bearing).toBeCloseTo(-2) // A quarter swing: 18° round
  expect(heroFrame(30000, [100], false).bearing).toBeCloseTo(-38) // and back the other way
  expect(heroFrame(40000, [100], false).bearing).toBeCloseTo(-20)
  expect(heroFrame(25000, [100], false).hour).toBe(2) // 50 h wraps to 2
})

it('shows the finished picture when motion is off', () => {
  expect(heroFrame(5000, [100, 200], true)).toEqual({
    drawnMiles: [100, 200],
    truckMile: 0,
    bearing: -20,
    hour: 0,
  })
})

const at = (level: string, represented_miles: number) =>
  ({ level, represented_miles }) as Checkpoint
const route = {
  id: 'r1',
  line: {
    coordinates: [
      [0, 0],
      [10, 0],
      [20, 0],
    ],
    miles: [0, 20, 35],
    seconds: [0, 1, 2],
  },
  checkpoints: [at('low', 30), at('high', 5)],
} as unknown as RouteOption

it('clips route stretches at the drawn mile', () => {
  const features = drawnRouteFeatures(route, 20)
  expect(features).toHaveLength(1)
  expect(features[0].properties).toEqual({ route: 'r1', level: 'low' })
  expect(features[0].geometry).toEqual({
    type: 'LineString',
    coordinates: [
      [0, 0],
      [10, 0],
    ],
  })
  expect(drawnRouteFeatures(route, 35)).toHaveLength(2)
  expect(drawnRouteFeatures(route, 0)).toHaveLength(0)
})

it('keeps the truck facing one way until the road clearly heads the other way', () => {
  expect(truckFacesLeft(-40, false)).toBe(true) // clearly left
  expect(truckFacesLeft(40, true)).toBe(false) // clearly right
  expect(truckFacesLeft(-5, false)).toBe(false) // a small wiggle: no change
  expect(truckFacesLeft(5, true)).toBe(true)
})
