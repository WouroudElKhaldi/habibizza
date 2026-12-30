import { button, expect, test } from './help'

// A browser without a graphics card has no WebGL, or a slow one that complains in the console. The app must work there too.
test.use({ launchOptions: { args: ['--disable-3d-apis'] } })

test('without a graphics card the app shows still pizzas, takes an order and follows it to the end', async ({ page }) => {
  for (const path of ['/app', '/app/pizza?category=lebanese', '/app/build/margherita']) {
    await page.goto(path)
    await expect(page.locator('img[src^="blob:"], img[src^="data:image/png"]').first(), path).toBeVisible()
    await expect(page.locator('canvas'), path).toHaveCount(0)
  }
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
