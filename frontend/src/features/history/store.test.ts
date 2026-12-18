import { expect, it } from 'vitest'
import { MAX_TRIPS, tripsToDrop } from './store'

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
