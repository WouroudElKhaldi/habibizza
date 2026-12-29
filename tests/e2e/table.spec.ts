import { addDish, button, expect, sitDown, tab, test, world } from './help'

test('a table of four orders, splits the bill and pays', async ({ context }) => {
  const pages = await sitDown(context, 'habibi-1', ['Omar', 'Lina', 'Sami', 'Maya'])
  const [omar, lina, sami, maya] = pages as [typeof pages[0], typeof pages[0], typeof pages[0], typeof pages[0]]
  await expect(omar.locator('.stackfaces > *')).toHaveText(['O', 'L', 'S', 'M'])

  await addDish(omar, 'Margherita')
  await addDish(lina, 'Diavola')
  await addDish(sami, 'Funghi')
  await addDish(maya, 'Quattro Formaggi')
  await omar.bringToFront()
  await tab(omar, 'Basket').click()
  for (const dish of ['Margherita', 'Diavola', 'Funghi', 'Quattro Formaggi']) await expect(omar.locator('.page').getByText(dish).first()).toBeVisible()
  await button(omar, 'Send to kitchen').click()
  await expect(omar.getByText('Waiting for the waiter to say yes')).toBeVisible()

  const waiter = await context.newPage()
  await waiter.goto('/dashboard/waiter?as=waiter')
  await button(waiter, /^Table 1: approve the first round/).click()
  await button(waiter, 'Yes, send').click()
  const mine = async () => { const w = await world(omar); return Object.values(w.sessions).find((s) => s.guests[0]?.name === 'Omar') }
  await expect.poll(async () => (await mine())?.approved).toBe(true)

  // Omar pays his own dish and half of Lina's.
  await omar.bringToFront()
  await tab(omar, 'Bill').click()
  await button(omar, /^Diavola/).click()
  await omar.locator('.bill-items li.on').filter({ hasText: 'Diavola' }).locator('.split').getByRole('button', { name: 'Lina' }).click()
  await omar.locator('.page > .ui-button').click()
  await button(omar, 'Confirm payment').click()
  await expect(omar.locator('.shares').getByText('Paid')).toHaveCount(1)

  // Lina and Sami pay what is left of their own.
  for (const [p, count] of [[lina, 2], [sami, 3]] as const) {
    await p.bringToFront()
    await tab(p, 'Bill').click()
    await p.locator('.page > .ui-button').click()
    await button(p, 'Confirm payment').click()
    await expect(p.locator('.shares').getByText('Paid')).toHaveCount(count)
  }

  // Maya takes the rest and hands the waiter cash.
  await maya.bringToFront()
  await tab(maya, 'Bill').click()
  await maya.getByRole('radio', { name: 'I pay for all' }).check()
  await button(maya, /Cash to the waiter/).click()
  await button(maya, /Call the waiter/).click()
  await expect(maya.getByText('The waiter is coming')).toBeVisible()

  await waiter.bringToFront()
  await waiter.getByRole('radio', { name: 'Bill' }).check()
  await button(waiter, /Take cash/).click()
  await button(waiter, 'Exact').click()
  await button(waiter, 'Take the cash').click()
  await waiter.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
  await expect(maya.getByText('All paid').first()).toBeVisible()
  await expect(omar.getByText('All paid').first()).toBeVisible()

  const s = await mine(), w = await world(omar)
  expect(s?.shares.map((x) => x.status)).toEqual(['PAID', 'PAID', 'PAID', 'PAID'])
  const due = w.orders.filter((o) => o.sessionId === s?.id).reduce((sum, o) => sum + o.quote.totalMinor, 0)
  expect(s?.shares.reduce((sum, x) => sum + x.amountMinor, 0)).toBe(due)
})
