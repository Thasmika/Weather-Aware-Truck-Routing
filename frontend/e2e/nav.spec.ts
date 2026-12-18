import { expect, test } from '@playwright/test'

test('the nav bar stays at the top of the home page and jumps to its sections', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Section links are hidden on phones')
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Weather-Aware Truck Routing' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  await nav.getByRole('link', { name: 'How it works' }).click()
  await expect(
    page.getByRole('heading', { name: 'How it picks the safest route' }),
  ).toBeInViewport()
  await expect(nav).toBeInViewport()
})

test('the nav bar opens the planner and returns to a home section', async ({ page, isMobile }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: 'Start planning' }).click()
  await expect(page).toHaveURL(/\/plan$/)
  await expect(nav.getByRole('link', { name: 'Start planning' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  if (isMobile) return
  await nav.getByRole('link', { name: 'Steps' }).click()
  await expect(page).toHaveURL(/\/#steps$/)
  await expect(page.getByRole('heading', { name: 'Plan a trip in four steps' })).toBeInViewport()
})

test('the hero text lines up with the nav bar on a wide screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Wide screens only')
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/')
  const left = (locator: import('@playwright/test').Locator) =>
    locator.evaluate((e) => Math.round(e.getBoundingClientRect().left))
  const nav = page.getByRole('navigation', { name: 'Main' })
  const brand = await left(nav.getByRole('link', { name: 'Weather-Aware Truck Routing' }))
  expect(brand).toBe(40) // Near the left edge, not in a centred column.
  expect(await left(page.getByRole('heading', { level: 1 }))).toBe(brand)
  expect(await left(page.getByRole('heading', { name: 'Plan a trip in four steps' }))).toBe(brand)
})

test('the nav bar stands apart from the dark hero below it', async ({ page }) => {
  await page.goto('/')
  const background = (selector: string) =>
    page.locator(selector).first().evaluate((e) => getComputedStyle(e).backgroundColor)
  const bar = await background('header')
  expect(bar).toBe('rgb(3, 42, 51)') // A deeper teal than the hero
  expect(bar).not.toBe(await background('main section'))
})

test('the logo keeps animating, unless motion is turned off', async ({ page }) => {
  const logo = page.getByRole('navigation', { name: 'Main' }).locator('.logo-pop')
  const truck = logo.locator('svg')
  await page.goto('/')
  // Pops in once, then keeps beating, with a pulse ring and a driving truck.
  await expect(logo).toHaveCSS('animation-name', 'logo-pop, logo-beat')
  await expect(logo).toHaveCSS('animation-iteration-count', '1, infinite')
  expect(await logo.evaluate((e) => getComputedStyle(e, '::after').animationName)).toBe('logo-ring')
  await expect(truck).toHaveCSS('animation-name', 'logo-drive')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(logo).toHaveCSS('animation-name', 'none')
  await expect(truck).toHaveCSS('animation-name', 'none')
})
