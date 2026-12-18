import { expect, type Page, test } from '@playwright/test'

test('an unknown address shows a not-found page with a way home', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page).toHaveTitle('Page not found | Weather-Aware Truck Routing')
  await page.getByRole('link', { name: 'Go to the home page' }).click()
  await expect(page).toHaveURL(/\/$/)
})

/** Puts a record straight into the browser's trip store, as an older or damaged copy might be. */
async function storeRecord(page: Page, record: object) {
  await page.goto('/history')
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('weather-aware-truck-routing', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('trips', { keyPath: 'id' })
        open.onsuccess = () => {
          const tx = open.result.transaction('trips', 'readwrite')
          tx.objectStore('trips').put(record)
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
      }),
    record,
  )
  await page.reload()
}

test('a damaged saved trip does not break the History page', async ({ page }) => {
  await storeRecord(page, { id: 'bad', savedAt: 1, trip: 'not a trip', plan: 5 })
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByText('No past trips yet')).toBeVisible()
})

test('a crash shows a message instead of a blank page', async ({ page }) => {
  // Passes the shape check, but its plan cannot be drawn, so the History card fails.
  const trip = {
    origin: { label: 'West', lat: 35, lon: -100 },
    destination: { label: 'East', lat: 35, lon: -95 },
    departure_local: '2026-12-19T08:20',
    load_lb: 20000,
    interval_miles: 25,
  }
  await storeRecord(page, { id: 'odd', savedAt: 1, trip, plan: { routes: [{}] } })
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toBeVisible()
})
