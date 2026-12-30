import { button, expect, stillPizzas, test } from './help'

// A browser without a graphics card may have no WebGL at all. The app must work there too.
test.use({ launchOptions: { args: ['--disable-3d-apis'] } })

test('without a graphics card the app shows still pizzas, takes an order and follows it to the end', async ({ page }) => {
  await stillPizzas(page)
  await page.goto('/app/me')
  await button(page, 'Demo controls').click()
  await page.getByRole('radio', { name: '20×' }).click()
  await page.goto('/app/pizza?category=classic')
  await button(page, /^Add to order/).click()
  await button(page, /^Checkout/).click()
  await page.getByRole('radio', { name: 'Whish Money' }).click()
  await button(page, /^Continue to pay/).click()
  await button(page, 'Approve in Whish (demo)').click()
  await expect(page).toHaveURL(/\/order\//, { timeout: 15_000 })
  await expect(page.getByText('How was it?')).toBeVisible({ timeout: 70_000 })
})
