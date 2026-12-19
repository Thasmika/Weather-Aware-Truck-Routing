import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

/** A real response for Denver to Salt Lake City, saved on a windy day in Wyoming. */
const plan = JSON.parse(readFileSync(new URL('../src/assets/example-plan.json', import.meta.url), 'utf8'))
const best = plan.routes[0]

async function openApp(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/styles/positron', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  await page.route('**/api/places*', (route) =>
    route.fulfill({
      json: {
        places: [
          { label: 'Denver, Colorado', lat: 39.74, lon: -104.98, timezone: 'America/Denver' },
          { label: 'Denver, Iowa', lat: 42.67, lon: -92.34, timezone: 'America/Chicago' },
        ],
      },
    }),
  )
  await page.route('**/api/trips/plan', (route) => route.fulfill({ json: plan }))
  await page.goto('/plan')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
  return errors
}

test('plan a trip, read the result and move through the forecast', async ({ page }) => {
  const errors = await openApp(page)

  // Address search works with the keyboard.
  await page.getByRole('combobox', { name: 'Origin' }).fill('denver')
  await expect(page.getByRole('option')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Origin' }).press('ArrowDown')
  await page.getByRole('combobox', { name: 'Origin' }).press('ArrowUp')
  await page.getByRole('combobox', { name: 'Origin' }).press('Enter')
  await expect(page.getByRole('combobox', { name: 'Origin' })).toHaveValue('Denver, Colorado')

  await page.getByRole('button', { name: 'Denver to Salt Lake City' }).click()
  const request = page.waitForRequest('**/api/trips/plan')
  await page.getByRole('button', { name: 'Compare routes' }).click()
  expect((await request).postDataJSON()).toMatchObject({ load_lb: 42000, interval_miles: 25 })

  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
  await expect(page.getByText(plan.recommendation.reason)).toBeVisible()
  await expect(page.getByRole('radio', { name: /^Route/ })).toHaveCount(3)
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(best.checkpoints.length)

  await rows.nth(2).click()
  await expect(page.locator('.maplibregl-popup')).toContainText('Mile 20')

  // The slider covers 48 hours and never calls the server.
  const calls: string[] = []
  page.on('request', (r) => r.url().includes('/api/') && calls.push(r.url()))
  const slider = page.getByRole('slider')
  await slider.press('ArrowRight')
  await expect(page.getByText('1 h after departure')).toBeVisible()
  // One small truck per route, and the slider moves them.
  const trucks = page.locator('.maplibregl-marker').filter({ hasText: /Truck [ABC]/ })
  await expect(trucks).toHaveCount(3)
  await expect(trucks.first().locator('svg')).toBeVisible()
  const before = await trucks.first().boundingBox()
  await slider.press('End')
  await expect(page.getByText('48 h after departure')).toBeVisible()
  await expect.poll(async () => (await trucks.first().boundingBox())?.x).not.toBe(before?.x)
  for (const layer of ['Wind', 'Rain', 'Snow', 'Risk']) {
    await page.getByRole('radio', { name: layer, exact: true }).check({ force: true })
  }
  expect(calls).toEqual([])

  await page.getByRole('radio', { name: 'Route C' }).check({ force: true })
  await expect(page.getByRole('heading', { name: 'Checkpoints on route C' })).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
  expect(errors).toEqual([])
})

test('explains what is missing and recovers from a failed request', async ({ page }) => {
  await openApp(page)
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByText('Choose an origin from the list.')).toBeVisible()
  await expect(page.getByText('Enter a load from 1 to 80,000 lb.')).toBeVisible()

  await page.route('**/api/trips/plan', (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'x', message: 'Weather limit.' } } }),
  )
  await page.getByRole('button', { name: 'Dallas to Atlanta' }).click()
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByRole('alert')).toContainText('Weather limit.')
  await page.unroute('**/api/trips/plan')
  await page.route('**/api/trips/plan', (route) => route.fulfill({ json: plan }))
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()
})

test('says so when no route is safe', async ({ page }) => {
  await openApp(page)
  const unsafe = { ...plan, recommendation: { ...plan.recommendation, safe: false } }
  await page.unroute('**/api/trips/plan')
  await page.route('**/api/trips/plan', (route) => route.fulfill({ json: unsafe }))
  await page.getByRole('button', { name: 'Dallas to Atlanta' }).click()
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByRole('heading', { name: /No safe route/ })).toBeVisible()
  await expect(page.getByText('Least risky', { exact: true })).toBeVisible()
})
