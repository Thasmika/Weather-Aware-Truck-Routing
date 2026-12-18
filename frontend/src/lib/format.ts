export function formatDuration(seconds: number): string {
  const total = Math.round(seconds / 60)
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  if (!hours) return `${minutes} min`
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`
}

const cache = new Map<string, Intl.DateTimeFormat>()

function formatter(timezone: string, options: Intl.DateTimeFormatOptions) {
  const key = timezone + JSON.stringify(options)
  let found = cache.get(key)
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', { timeZone: timezone, ...options })
    cache.set(key, found)
  }
  return found
}

const CLOCK = {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
} as const

/** "Sat 8:00 AM MST", in the time zone of the place. */
export function formatTime(date: string | number, timezone: string): string {
  return formatter(timezone, CLOCK).format(new Date(date)).replace(',', '')
}

/** "Sat, Dec 19, 8:00 AM MST" */
export function formatDateTime(date: string | number, timezone: string): string {
  return formatter(timezone, { ...CLOCK, month: 'short', day: 'numeric' }).format(new Date(date))
}

export const formatMiles = (miles: number) => `${Math.round(miles).toLocaleString('en-US')} mi`

/** Tomorrow at 8:00, in the format a datetime-local input uses. */
export function tomorrowMorning(now = new Date()): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T08:00`
}
