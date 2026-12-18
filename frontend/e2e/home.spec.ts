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

test('the home hero shows the live example map', async ({ page }) => {
  // Tests need no network: nothing from outside, except an empty map style.
  // Playwright tries the most recent route first.
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort())
  await page.route('https://tiles.openfreemap.org/**', (r) =>
    r.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
  await page.goto('/')
  await expect(page.getByTestId('hero-map')).toHaveAttribute('data-ready', 'true', { timeout: 15000 })
  await expect(page.getByRole('img', { name: /Map of three truck routes/ })).toBeAttached()
})

test('the home page welcomes the visitor', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Welcome to Weather-Aware Truck Routing')).toBeVisible()
})

test('home sections are visible with motion turned off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const card = page.getByRole('listitem').filter({ hasText: 'Watch the weather' })
  await expect(card).toHaveCSS('opacity', '1')
})

test('step cards rise in when scrolled to', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('listitem').filter({ hasText: 'Watch the weather' })
  await card.scrollIntoViewIfNeeded()
  await expect(card).toHaveClass(/revealed/)
  await expect(card).toHaveCSS('opacity', '1')
})

const plan = readFileSync(new URL('../src/assets/example-plan.json', import.meta.url), 'utf8')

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

test('risk levels show as cards that tilt toward the pointer', async ({ page, isMobile }) => {
  await page.goto('/')
  const levels = page.getByRole('list', { name: 'Risk levels' })
  await levels.scrollIntoViewIfNeeded()
  await expect(levels.getByRole('listitem')).toHaveCount(5)
  const low = levels.getByRole('listitem').first()
  await expect(low).toContainText('Low')
  await expect(low).toContainText('Under 25')
  await expect(levels.getByRole('listitem').last()).toContainText('55 or more')
  await expect(page.getByText('Over 30,000 lb')).toBeVisible()

  test.skip(isMobile, 'No pointer to tilt toward on phones')
  const box = (await low.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.1)
  await expect(low.locator('.tilt')).not.toHaveCSS('transform', 'none')
  expect(await low.locator('.tilt').evaluate((e) => e.style.getPropertyValue('--ry'))).not.toBe('')
})
