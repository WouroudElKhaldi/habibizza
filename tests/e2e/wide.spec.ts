import type { Page } from '@playwright/test'
import { button, expect, test } from './help'

const box = async (page: Page, name: string | RegExp, role: 'button' | 'radio' | 'tab' | 'checkbox' = 'button') => {
  const at = await page.getByRole(role, { name }).filter({ visible: true }).first().boundingBox()
  if (!at) throw new Error(`${name} is not on the page`)
  return at
}
const tidy = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('tablets and unfolded phones use the full width, a phone on its side keeps its column', async ({ page }) => {
  for (const [width, height, inRow] of [[626, 890, 2], [820, 1180, 2], [1180, 820, 3], [390, 844, 1], [844, 390, 1]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/app/menu')
    const one = await box(page, /^Lebanese, /), wide = width >= 600 && height >= 500, used = Math.min(width, wide ? width : 480)
    expect(Math.round((used - 20) / (one.width + 12)), `cards in a row at ${width}x${height}`).toBe(inRow)
    // The page slides in first.
    await expect.poll(async () => Math.round((await box(page, /^Lebanese, /)).x), { message: `start at ${width}x${height}` }).toBe(Math.round((width - used) / 2 + 16))
    expect(await tidy(page), `no sideways scrolling at ${width}x${height}`).toBe(true)
  }
})

test('an unfolded phone shows the pizza beside its choices, and folding it loses nothing', async ({ page }) => {
  await page.setViewportSize({ width: 744, height: 683 })
  await page.goto('/app/build/margherita')
  await button(page, 'Toppings').click()
  const topping = page.getByRole('checkbox', { name: 'Beef pepperoni' })
  await topping.click()
  await expect(topping).toBeChecked()
  expect((await box(page, 'Toppings')).x).toBeGreaterThan(744 * 0.4)
  for (const [width, height] of [[344, 744], [744, 683]] as const) {
    await page.setViewportSize({ width, height })
    await expect(topping, `at ${width}`).toBeChecked()
    await expect(button(page, /^Add/)).toBeInViewport({ ratio: 1 })
  }
  await button(page, /^Add/).click()
  await expect(page.getByRole('tab', { name: /^Cart, 1/ })).toBeVisible()
})

test('a category opens its pizzas one by one, and sides and drinks open as a list', async ({ page }) => {
  for (const [name, address] of [[/^Lebanese, /, /\/pizza\?category=lebanese$/], [/^Sides/, /\/pizzas\?category=sides$/]] as const) {
    await page.goto('/app/menu')
    await button(page, name).click()
    await expect(page).toHaveURL(address)
  }
})
