import { addDish, button, expect, sitDown, tab, test } from './help'

test('one order moves from the table to the kitchen to the waiter and back', async ({ context }) => {
  const kitchen = await context.newPage(), waiter = await context.newPage()
  await kitchen.setViewportSize({ width: 1280, height: 800 })
  await kitchen.goto('/dashboard/kitchen?as=chef')
  await waiter.goto('/dashboard/waiter?as=waiter')
  const ticket = kitchen.getByRole('article').filter({ has: kitchen.getByRole('heading', { name: 'Table 1', exact: true }) })
  await expect(kitchen.getByRole('article').first()).toBeVisible()
  await expect(ticket).toHaveCount(0)

  const [guest] = await sitDown(context, 'habibi-1', ['Nour'])
  if (!guest) throw new Error('nobody sat down')
  await addDish(guest, 'Margherita')
  await tab(guest, 'Basket').click()
  await button(guest, 'Send to kitchen').click()
  await expect(guest.getByText('Waiting for the waiter to say yes')).toBeVisible()
  await expect(ticket, 'the kitchen waits for the waiter').toHaveCount(0)

  await waiter.bringToFront()
  await button(waiter, /^Table 1: approve the first round/).click()
  await button(waiter, 'Yes, send').click()

  // No window is ever reloaded.
  await kitchen.bringToFront()
  await expect(ticket).toHaveCount(1)
  await expect(ticket).toContainText('Margherita')
  for (const [now, next] of [['Waiting', 'Oven'], ['Oven', 'Slice'], ['Slice', 'Pack'], ['Pack', 'Ready']]) await ticket.getByRole('button', { name: new RegExp(`${now}.*${next}`) }).click()
  await expect(kitchen.getByRole('region', { name: 'Ready' }).getByRole('heading', { name: 'Table 1', exact: true })).toBeVisible()
  await expect(guest.getByRole('list', { name: 'Margherita: Ready' })).toBeVisible()

  await waiter.bringToFront()
  await button(waiter, 'Served').click()
  await expect(guest.getByRole('list', { name: 'Margherita: Served' })).toBeVisible()
  await expect(ticket).toHaveCount(0)
})
