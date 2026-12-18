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
  expect(await left(page.getByRole('heading', { level: 1 }))).toBe(brand)
  expect(await left(page.getByRole('heading', { name: 'Plan a trip in four steps' }))).toBe(brand)
})
