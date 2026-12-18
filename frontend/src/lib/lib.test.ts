import { expect, it } from 'vitest'
import type { Checkpoint, RouteLine } from '../api/types'
import { formatDuration, formatTime, tomorrowMorning } from './format'
import { positionAt, riskStretches, sliceLine } from './line'

const line: RouteLine = {
  coordinates: [[0, 0], [10, 0], [10, 10]],
  miles: [0, 100, 200],
  seconds: [0, 3600, 10800],
}

it('finds where the truck is at a given time', () => {
  expect(positionAt(line, line.seconds, 1800)).toEqual([5, 0])
  expect(positionAt(line, line.seconds, 7200)).toEqual([10, 5])
  expect(positionAt(line, line.seconds, 99999)).toEqual([10, 10])
})

it('cuts a line at exact miles and keeps its corners', () => {
  expect(sliceLine(line, 50, 150)).toEqual([[5, 0], [10, 0], [10, 5]])
})

it('joins neighbouring checkpoints with the same risk', () => {
  const at = (level: string, represented_miles: number) =>
    ({ level, represented_miles }) as Checkpoint
  expect(riskStretches([at('low', 10), at('low', 20), at('high', 5)])).toEqual([
    { level: 'low', from: 0, to: 30 },
    { level: 'high', from: 30, to: 35 },
  ])
})

it('formats times in the zone of the place', () => {
  expect(formatTime('2026-12-19T15:00:00Z', 'America/Denver')).toBe('Sat 8:00 AM MST')
  expect(formatDuration(7199)).toBe('2 h')
  expect(formatDuration(5400)).toBe('1 h 30 min')
  expect(tomorrowMorning(new Date(2026, 11, 31, 23, 0))).toBe('2027-01-01T08:00')
})
