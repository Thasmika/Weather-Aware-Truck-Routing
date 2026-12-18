/**
 * Past trips, saved in this browser with IndexedDB. Nothing is sent to a server.
 * A plan with its heatmap is about 250 KB, too much for localStorage's few megabytes.
 */
import type { Plan, PlanRequest } from '../../api/types'

export const MAX_TRIPS = 20

export interface SavedTrip {
  id: string
  /** When it was planned, in milliseconds since 1970. */
  savedAt: number
  trip: PlanRequest
  plan: Plan
}

const DATABASE = 'weather-aware-truck-routing'
const STORE = 'trips'

/** Ids of the oldest trips beyond MAX_TRIPS, oldest first. */
export function tripsToDrop(trips: Pick<SavedTrip, 'id' | 'savedAt'>[]): string[] {
  return [...trips]
    .sort((a, b) => a.savedAt - b.savedAt)
    .slice(0, Math.max(0, trips.length - MAX_TRIPS))
    .map((t) => t.id)
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Leaves out records that are damaged or from an older version of the app. */
export function usableTrips(records: unknown[]): SavedTrip[] {
  return records.filter(
    (r): r is SavedTrip =>
      isObject(r) &&
      typeof r.id === 'string' &&
      typeof r.savedAt === 'number' &&
      isObject(r.trip) &&
      isObject(r.trip.origin) &&
      isObject(r.trip.destination) &&
      isObject(r.plan) &&
      Array.isArray(r.plan.routes),
  )
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** Runs one transaction and resolves with `result` once it is written. */
async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = work(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request ? request.result : undefined)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

/** Newest first. */
export async function listTrips(): Promise<SavedTrip[]> {
  const records = (await run<unknown[]>('readonly', (store) => store.getAll())) ?? []
  return usableTrips(records).sort((a, b) => b.savedAt - a.savedAt)
}

export async function saveTrip(trip: PlanRequest, plan: Plan): Promise<SavedTrip> {
  const saved: SavedTrip = { id: crypto.randomUUID(), savedAt: Date.now(), trip, plan }
  await run('readwrite', (store) => store.put(saved))
  const extra = tripsToDrop(await listTrips())
  if (extra.length) await run('readwrite', (store) => extra.forEach((id) => store.delete(id)))
  return saved
}

export async function deleteTrip(id: string): Promise<void> {
  await run('readwrite', (store) => store.delete(id))
}

export async function clearTrips(): Promise<void> {
  await run('readwrite', (store) => store.clear())
}
