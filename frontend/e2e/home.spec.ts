import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('the home page opens the planner, and Back returns', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Know the weather')
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(wide).toBe(0)

  await page.getByRole('link', { name: 'Plan a trip', exact: true }).click()
  await expect(page).toHaveURL(/\/plan$/)
  await expect(page.getByRole('button', { name: 'Compare routes' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Compare routes' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Plan a trip', exact: true })).toBeVisible()
})

const plan = readFileSync(new URL('./fixtures/plan.json', import.meta.url), 'utf8')

for (const { button, see } of [
  { button: /Compare routes/, see: 'Take route A' },
  { button: /Check checkpoints/, see: 'Checkpoints on route A' },
]) {
  test(`the home step ${button.source} opens that part with an example`, async ({ page }) => {
    await page.route('**/api/trips/plan', (r) => r.fulfill({ body: plan, contentType: 'application/json' }))
    await page.goto('/')
    await page.getByRole('link', { name: button }).click()
    await expect(page.getByRole('heading', { name: see })).toBeInViewport()
    await expect(page.getByText('Example trip', { exact: true })).toHaveCount(1)
  })
}

test('the weather step plays the forecast', async ({ page }) => {
  await page.route('**/api/trips/plan', (r) => r.fulfill({ body: plan, contentType: 'application/json' }))
  await page.goto('/')
  await page.getByRole('link', { name: /Watch the weather/ }).click()
  await expect(page.getByRole('button', { name: 'Pause forecast' })).toBeInViewport()
  await expect(page.getByText(/^[2-9] h after departure/)).toBeVisible()
})

test('later steps use the trip from step 1', async ({ page }) => {
  let requests = 0
  await page.route('**/api/trips/plan', (r) => {
    requests++
    return r.fulfill({ body: plan, contentType: 'application/json' })
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Plan a trip', exact: true }).click()
  await page.getByRole('button', { name: 'Dallas to Atlanta' }).click()
  await page.getByRole('button', { name: 'Compare routes' }).click()
  await expect(page.getByRole('heading', { name: 'Take route A' })).toBeVisible()

  await page.getByRole('link', { name: 'Weather-Aware Truck Routing' }).click()
  await expect(page.getByText(/Steps 2 to 4 show your trip, Dallas, Texas to Atlanta/)).toBeVisible()
  await page.getByRole('link', { name: /Check checkpoints/ }).click()
  await expect(page.getByRole('heading', { name: 'Checkpoints on route A' })).toBeInViewport()
  await expect(page.getByText('Dallas, Texas to Atlanta, Georgia')).toHaveCount(1)
  await expect(page.getByText('Example trip', { exact: true })).toHaveCount(0)
  expect(requests).toBe(1)
})
