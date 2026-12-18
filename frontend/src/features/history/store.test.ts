import { expect, it } from 'vitest'
import { MAX_TRIPS, tripsToDrop, usableTrips } from './store'

const saved = (id: string, savedAt: number) => ({ id, savedAt })

it('keeps the newest trips and drops the oldest beyond the limit', () => {
  const trips = Array.from({ length: MAX_TRIPS + 2 }, (_, i) => saved(`t${i}`, i))
  expect(tripsToDrop(trips)).toEqual(['t0', 't1'])
})

it('drops nothing while under the limit', () => {
  expect(tripsToDrop([saved('a', 1), saved('b', 2)])).toEqual([])
})

it('keeps 20 trips', () => {
  expect(MAX_TRIPS).toBe(20)
})

it('skips damaged or old records instead of failing', () => {
  const good = {
    id: 'a',
    savedAt: 1,
    trip: { origin: {}, destination: {} },
    plan: { routes: [] },
  }
  const records = [good, { id: 'b', savedAt: 2, trip: 'x', plan: 5 }, null, { id: 'c' }]
  expect(usableTrips(records)).toEqual([good])
})
