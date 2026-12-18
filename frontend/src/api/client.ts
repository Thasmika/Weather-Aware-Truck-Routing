import type { Place, Plan, PlanRequest } from './types'

/** Empty in development, where Vite forwards /api to Django. */
const API_URL = import.meta.env.VITE_API_URL ?? ''

export class ApiError extends Error {
  fields: Record<string, string>

  constructor(message: string, fields: Record<string, string> = {}) {
    super(message)
    this.fields = fields
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_URL + url, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Could not reach the server. Check your connection and try again.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    throw new ApiError(
      body?.error?.message ?? 'The server had a problem. Try again in a moment.',
      body?.error?.fields,
    )
  }
  return body
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const url = `/api/places?q=${encodeURIComponent(query)}`
  return (await request<{ places: Place[] }>(url, { signal })).places
}

export function planTrip(trip: PlanRequest): Promise<Plan> {
  return request('/api/trips/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
  })
}
