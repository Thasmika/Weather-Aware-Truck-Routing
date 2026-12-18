import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

const plan = JSON.parse(
  readFileSync(new URL('../src/assets/example-plan.json', import.meta.url), 'utf8'),
)

async function planTrip(page: Page) {
  await page.route('**/styles/positron', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  await page.route('**/api/trips/plan', (route) => route.fulfill({ json: plan }))
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Denver to Salt Lake City' }).click()
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
}

const history = (page: Page) => page.getByRole('link', { name: 'History' })

test('a planned trip is kept in history, and opens again as it was', async ({ page }) => {
  await planTrip(page)
  await history(page).click()
  await expect(page).toHaveURL(/\/history$/)
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeVisible()

  const trips = page.getByRole('list', { name: 'Past trips' }).getByRole('listitem')
  await expect(trips).toHaveCount(1)
  await expect(trips.first()).toContainText('Denver, Colorado to Salt Lake City, Utah')
  await expect(trips.first()).toContainText('42,000 lb')
  await expect(trips.first()).toContainText('Take route A')

  // Kept after a reload: it is saved in the browser, not only in memory.
  await page.reload()
  await expect(trips).toHaveCount(1)

  await trips.first().getByRole('link', { name: /Open/ }).click()
  await expect(page).toHaveURL(/\/plan\?show=routes$/)
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
  await expect(page.getByText(/^Saved trip, planned /)).toBeVisible()
})

test('trips can be deleted one at a time or all together', async ({ page }) => {
  await planTrip(page)
  await page.getByRole('button', { name: 'Edit trip' }).click()
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
  await history(page).click()

  const trips = page.getByRole('list', { name: 'Past trips' }).getByRole('listitem')
  await expect(trips).toHaveCount(2)
  await trips
    .first()
    .getByRole('button', { name: /Delete/ })
    .click()
  await expect(trips).toHaveCount(1)

  await page.getByRole('button', { name: 'Clear all' }).click()
  await page.getByRole('button', { name: 'Yes, delete all' }).click()
  await expect(page.getByText('No past trips yet')).toBeVisible()
  await page.reload()
  await expect(page.getByText('No past trips yet')).toBeVisible()
})

test('example trips from the home page are not kept', async ({ page }) => {
  await page.route('**/styles/positron', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  await page.route('**/api/trips/plan', (route) => route.fulfill({ json: plan }))
  await page.goto('/plan?show=routes')
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
  await history(page).click()
  await expect(page.getByText('No past trips yet')).toBeVisible()
})
