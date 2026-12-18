import type { Level } from '../api/types'

export const LEVELS: Level[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

export const LEVEL_NAME: Record<Level, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

/** Same values as the --color-* tokens in index.css. Canvas and WebGL need them as data. */
export const LEVEL_COLOR: Record<Level, string> = {
  low: '#2c8c63',
  moderate: '#e0ab00',
  high: '#e86f0c',
  severe: '#cf2030',
  no_travel: '#5b1a78',
}

/** Routes are named by rank: A is the best. */
export const routeLetter = (rank: number) => String.fromCharCode(64 + rank)
