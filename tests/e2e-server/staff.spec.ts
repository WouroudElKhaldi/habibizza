import { accounts, button, expect, password, signIn, test, toast } from './help.ts'

test('a wrong password stays outside, the right one comes in, and after signing out the door is closed', async ({ open, refused }) => {
  const p = await open(), door = p.getByRole('heading', { name: 'Staff sign-in' })
  await p.goto('/dashboard/promotions')
  await expect(door).toBeVisible()
  refused(401, '/v1/staff/auth/login')
  await password(p, 'tala', 'not the password')
  await expect(p.getByText('The email or the password is not right.')).toBeVisible()
  await signIn(p, 'tala', 'promotions')
  await expect(p.getByText('Welcome, habibi').first()).toBeVisible()
  await button(p, /^Signed in as Tala/).click()
  await p.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click()
  await expect(door).toBeVisible()
  await p.reload()
  await expect(door, 'also after a new start of the page').toBeVisible()
})

test('an order from the app goes from the desk through the kitchen to the door', async ({ open }) => {
  const [desk, kitchen, rider] = [await signIn(await open(), 'dana', 'desk'), await signIn(await open(), 'hadi', 'kitchen'), await signIn(await open(), 'ali', 'rider')]
  const at = (column: string) => desk.getByRole('region', { name: column, exact: true }).getByRole('article').filter({ hasText: number })
  let number = 'Lina Example'
  number = /#\d+/.exec(await at('New').innerText())?.[0] ?? ''
  expect(number).toMatch(/#\d+/)
  await at('New').getByRole('button', { name: 'Accept' }).click()
  await at('Preparing').getByRole('button', { name: 'Choose a rider' }).click()
  await desk.getByRole('dialog').getByRole('button', { name: /Ali Hammoud/ }).click()
  await expect(desk.getByRole('dialog')).toHaveCount(0)
  await expect(at('Preparing')).toContainText('Ali Hammoud')

  // Nobody reloads anything: every screen hears what the others do.
  const ticket = kitchen.getByRole('article').filter({ hasText: number }), trip = rider.getByRole('article').filter({ hasText: number })
  await expect(trip).toContainText('Still cooking')
  const dishes = ticket.getByRole('listitem').filter({ has: kitchen.locator('.dish-go') })
  await expect(dishes).toHaveCount(2)
  while (await dishes.count()) {
    const step = dishes.first().locator('.dish-go'), before = await step.innerText()
    await step.click()
    await expect.poll(async () => (await dishes.count()) === 0 || (await dishes.first().locator('.dish-go').innerText()) !== before).toBe(true)
  }
  await expect(at('Ready')).toBeVisible()

  await trip.getByRole('button', { name: 'Picked up' }).click()
  await expect(at('On the way')).toBeVisible()
  await trip.getByRole('button', { name: 'I am here' }).click()
  await trip.getByRole('button', { name: 'Hand it over' }).click()
  await rider.getByLabel('Code').fill(accounts().door)
  await rider.getByRole('dialog').getByRole('button', { name: 'Delivered' }).click()
  await expect(trip).toHaveCount(0)
  await expect(at('On the way')).toHaveCount(0)
})

test('the cashier sells at the counter, gives the receipt, then counts and closes the drawer', async ({ open }) => {
  const p = await signIn(await open(), 'maya', 'till'), box = p.getByRole('dialog'), bill = p.locator('.bill')
  await p.locator('.product-add').filter({ hasText: 'Margherita' }).click()
  await p.locator('.product-add').filter({ hasText: 'Ayran' }).click()
  const total = Number(/\$([\d.]+)/.exec(await bill.locator('.total').innerText())?.[1])
  await button(p, 'Send and take payment').click()
  await box.getByRole('button', { name: 'Exact' }).click()
  await box.getByRole('button', { name: 'Take the cash' }).click()
  await expect(box.locator('.receipt')).toContainText(total.toFixed(2))
  await box.getByRole('button', { name: 'Done' }).click()

  await p.locator('.drawer-btn').click()
  await box.getByText('Close', { exact: true }).click()
  await box.getByLabel('Dollars counted').fill('100')
  await box.getByLabel('Pounds counted').fill('2000000')
  await button(p, 'Close my drawer').click()
  // $100 to begin with, $14.63 from a table before, and this sale.
  await expect(box).toContainText(`$${(114.63 + total).toFixed(2)}`)
  await box.getByRole('button', { name: 'Done' }).click()
  await expect(p.locator('.till-bar')).toContainText('Drawer closed')
})

test('a delivery area is drawn, saved and still there afterwards', async ({ open }) => {
  const p = await signIn(await open(), 'samir', 'branches'), corners = p.locator('.area-corner:not(.is-middle)')
  await p.getByRole('link', { name: 'Delivery areas' }).first().click()
  await button(p, 'Add an area').click()
  await p.getByLabel('Name', { exact: true }).fill('Near the shop')
  await p.getByLabel('Delivery fee').fill('1.50')
  const n = await corners.count()
  await p.locator('.is-middle').first().click()
  await expect(corners).toHaveCount(n + 1)
  await button(p, 'Save').click()
  await toast(p, 'The areas count from now on.')
  await p.reload()
  const saved = p.locator('.area-list').getByRole('button', { name: /^Near the shop/ })
  await expect(saved).toContainText('$1.50')
  await saved.click()
  await expect(corners).toHaveCount(n + 1)
})

test('a dish is put away and brought back, switched off', async ({ open }) => {
  const p = await signIn(await open(), 'nour', 'menu'), tab = (name: string) => p.locator('main .segmented').first().getByText(name, { exact: true })
  const row = p.locator('.menu-list').getByRole('listitem').filter({ hasText: 'Pepperoni' })
  await row.locator('.menu-open').click()
  await button(p, 'Put away').click()
  await button(p, 'Put it away').click()
  await toast(p, 'Pepperoni is in the archive')
  await expect(p.locator('.menu-list').getByRole('listitem').first()).toBeVisible()
  await expect(row).toHaveCount(0)
  await tab('Archive').click()
  await button(p, 'Bring back Pepperoni').click()
  await toast(p, 'Nothing is put away')
  await tab('Dishes').click()
  await expect(row.getByRole('switch')).not.toBeChecked()
})
