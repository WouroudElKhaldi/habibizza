import { button, expect, test, world } from './help'

test.use({ viewport: { width: 1366, height: 800 } })

test('the cashier counts the drawer without knowing the sum; the manager may see it', async ({ context, page: p }) => {
  await p.goto('/dashboard/till?as=cashier')
  const bar = p.locator('.till-bar'), box = p.getByRole('dialog')
  await expect(bar).toContainText('Drawer open')
  await expect(bar.locator('.drawer-btn'), 'no amount on the button').not.toContainText(/\$|LBP|\d/)
  await bar.locator('.drawer-btn').click()
  await expect(box).toContainText('Started with')
  await expect(box).not.toContainText('Should be inside')
  await box.getByText('Close', { exact: true }).click()
  await box.getByLabel('Dollars counted').fill('1')
  await box.getByLabel('Pounds counted').fill('0')
  await expect(box.locator('.note'), 'typing a number tells nothing').toHaveCount(0)

  const boss = await context.newPage()
  await boss.goto('/dashboard/money?as=manager')
  await boss.getByRole('radio', { name: /^Drawers/ }).check()
  await expect(boss.getByText('Should be inside').first()).toBeVisible()
  await boss.close()

  await button(p, 'Close my drawer').click()
  await expect(box).toContainText('Expected')
  await expect(box).toContainText('Difference')
  expect((await world(p)).drawers.some((d) => d.counted?.USD === 100 && d.closedAt)).toBe(true)
  await box.getByRole('button', { name: 'Done' }).click()
  await expect(bar).toContainText('Drawer closed')

  // The waiter went home without counting.
  const later = await context.newPage(), dialog = later.getByRole('dialog')
  await later.goto('/dashboard/money?as=manager&tab=drawers')
  await button(later, 'Count and close it').first().click()
  await dialog.getByLabel('Dollars counted').fill('50')
  await dialog.getByLabel('Pounds counted').fill('0')
  await expect(dialog.getByRole('button', { name: 'Close this drawer' }), 'not without a reason').toBeDisabled()
  await dialog.getByRole('button', { name: 'Went home without counting' }).click()
  await dialog.getByRole('button', { name: 'Close this drawer' }).click()
  await expect(dialog).toHaveCount(0)
  expect((await world(later)).drawers.every((d) => d.closedAt)).toBe(true)
})
