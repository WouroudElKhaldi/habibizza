import { button, expect, test, world } from './help'

test('a phone order goes from Home through a category to the door', async ({ page }) => {
  await page.goto('/app/me')
  // The demo kitchen cooks by itself; twenty times faster is its own setting.
  await button(page, 'Demo controls').click()
  await page.getByRole('radio', { name: '20×' }).click()
  await expect.poll(async () => (await world(page)).demo.speed).toBe(20)

  await page.goto('/app')
  await button(page, 'Classic').click()
  await expect(page).toHaveURL(/\/pizza\?category=classic/)
  await expect(page.getByRole('heading', { name: 'Margherita' })).toBeVisible()
  await button(page, /^Add to order/).click()
  await button(page, /^Checkout/).click()
  await page.getByRole('radio', { name: 'Whish Money' }).click()
  await button(page, /^Continue to pay/).click()
  await button(page, 'Approve in Whish (demo)').click()
  await expect(page).toHaveURL(/\/order\//, { timeout: 15_000 })

  const id = page.url().split('/').pop()
  const mine = async () => (await world(page)).orders.find((o) => o.id === id)
  await expect.poll(async () => (await mine())?.status, { timeout: 60_000 }).toBe('DELIVERED')
  await expect(page.getByText('How was it?')).toBeVisible({ timeout: 20_000 })
  const o = await mine()
  expect(o?.lines.map((l) => l.name[0])).toEqual(['Margherita'])
  expect(o?.payment.status).toBe('CAPTURED')
  expect(o?.history.map((h) => h.status)).toEqual(['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'])
})
