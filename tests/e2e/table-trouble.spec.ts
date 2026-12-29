import type { BrowserContext, Page } from '@playwright/test'
import { addDish, button, expect, tab, test, world } from './help'

/** Omar opens table 1 from the plan in the app, the others join there with the code. */
async function evening(context: BrowserContext, names: string[]) {
  const pages: Page[] = []
  for (const name of names) {
    const p = await context.newPage()
    await p.goto('/app/restaurant')
    await button(p, /^Table 1,/).first().click()
    await button(p, pages.length ? 'Join this table' : 'Order at this table').click()
    await p.getByLabel('Your name').fill(name)
    if (pages.length) { await p.getByLabel('4-digit code').fill((await party(p))?.code ?? ''); await button(p, 'Join the table').click() } else await button(p, 'Open the table').click()
    await expect(p.locator('.party')).toBeVisible()
    pages.push(p)
  }
  return pages as [Page, ...Page[]]
}
const party = async (p: Page) => Object.values((await world(p)).sessions).find((s) => s.guests[0]?.name === 'Omar')
async function send(p: Page) { await p.bringToFront(); await tab(p, 'Basket').click(); await button(p, 'Send to kitchen').click(); await expect(p.getByText('Our dishes')).toBeVisible() }
async function approve(context: BrowserContext) {
  const waiter = await context.newPage()
  await waiter.goto('/dashboard/waiter?as=waiter')
  await button(waiter, /^Table 1: approve the first round/).click()
  await button(waiter, 'Yes, send').click()
  await expect.poll(async () => (await party(waiter))?.approved).toBe(true)
  return waiter
}
const pay = (p: Page) => p.locator('.page > .ui-button')
/** The demo panel: three quick taps on the logo open it too, the word "Demo" is quicker. */
async function demo(p: Page, choice: string) { await button(p, 'Demo').click(); await button(p, choice).click(); await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click() }

test('a waiting payment is never replaced by a second one', async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await addDish(omar, 'Diavola'); await send(omar); await approve(context)
  await omar.bringToFront()
  await tab(omar, 'Bill').click()
  await button(omar, /^Diavola/).click() // only the Margherita, in cash
  await button(omar, /Cash to the waiter/).click()
  await pay(omar).click()
  await omar.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(omar.getByText('Your payment is waiting for the waiter')).toBeVisible()
  // Paying again would throw the first payment away, and the button would show another amount than is taken.
  await expect(omar.getByText('How do you want to pay?')).toBeHidden()
  await button(omar, 'Your payment is waiting for the waiter').click()
  await button(omar, 'Pay another way').click()
  await expect(omar.getByText('How do you want to pay?')).toBeVisible()
  expect((await party(omar))?.shares).toEqual([])
})

test('the money kept for someone who left is free again after ten minutes', async ({ context }) => {
  const [omar, lina] = await evening(context, ['Omar', 'Lina']) as [Page, Page]
  await addDish(omar, 'Margherita'); await send(omar); await approve(context)
  await omar.bringToFront(); await tab(omar, 'Bill').click(); await omar.getByRole('radio', { name: 'I pay for all' }).check(); await pay(omar).click()
  await expect(button(omar, 'Confirm payment')).toBeVisible()
  await omar.close()
  await lina.bringToFront(); await lina.clock.install(); await tab(lina, 'Bill').click()
  await expect(lina.getByText('Everything is covered. Waiting for the last payment.')).toBeVisible()
  await lina.clock.fastForward('10:30')
  await expect(lina.getByText('How do you want to pay?')).toBeVisible()
  await lina.getByRole('radio', { name: 'I pay for all' }).check(); await pay(lina).click(); await button(lina, 'Confirm payment').click(); await lina.clock.fastForward(3000)
  await expect(lina.getByText('All paid').first()).toBeVisible()
  expect((await party(lina))?.shares.map((x) => [x.label, x.status])).toEqual([['Lina', 'PAID']])
})

test('leaving for the app while the round is being sent still sends it', async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await tab(omar, 'Basket').click(); await button(omar, 'Send to kitchen').click()
  await omar.getByRole('link', { name: 'Back to the app' }).click()
  await expect(omar).toHaveURL(/\/app\/?$/)
  await expect.poll(async () => (await party(omar))?.rounds).toBe(1)
})

test('a round is sent once when the guest leaves, comes back and the seconds end', async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await tab(omar, 'Basket').click(); await button(omar, 'Send to kitchen').click()
  // What a phone does with a page that is kept in memory: it hides, twice here, and shows again with its timers.
  await omar.evaluate(() => { for (let i = 0; i < 2; i++) dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })) })
  await expect(omar.getByText('Our dishes')).toBeVisible()
  await omar.waitForTimeout(6500) // longer than the seconds of Undo
  await expect(omar.getByText('Someone just changed the basket')).toBeHidden()
  expect((await party(omar))?.rounds).toBe(1)
  const id = (await party(omar))?.id
  expect((await world(omar)).orders.filter((o) => o.sessionId === id)).toHaveLength(1)
})

test('a payment being checked is not forgotten when the waiter moves the party', async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await send(omar); const waiter = await approve(context)
  await omar.bringToFront(); await demo(omar, 'Unknown'); await tab(omar, 'Bill').click(); await pay(omar).click(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('We are checking your payment.')).toBeVisible()
  await waiter.bringToFront(); await waiter.getByRole('dialog').getByText('Table', { exact: true }).click()
  await waiter.getByRole('group', { name: 'Move everyone to' }).getByRole('button', { name: /^4/ }).click()
  await expect.poll(async () => { const w = await world(waiter), s = await party(waiter); return w.tables.find((x) => x.id === s?.tableId)?.number }).toBe('4')
  await omar.bringToFront(); await expect(omar.locator('.party')).toContainText('Table 4')
  await omar.goto('/app'); await button(omar, /You sit at table 4.*Back to your table$/).click()
  await expect(omar).toHaveURL(/\/t\/habibi-4$/)
  await expect(omar.getByText('We are checking your payment.')).toBeVisible()
  await expect(button(omar, 'Confirm payment')).toBeHidden()
})

test('a dish that runs out in the basket says who has to change it', async ({ context }) => {
  const [omar, lina] = await evening(context, ['Omar', 'Lina']) as [Page, Page]
  await addDish(omar, 'Margherita'); await addDish(lina, 'Diavola'); await tab(lina, 'Basket').click()
  const chef = await context.newPage(); await chef.goto('/dashboard/menu?as=owner')
  const id = (await world(chef)).products.find((x) => x.slug === 'diavola')?.id ?? ''
  await chef.evaluate((x) => { const w = JSON.parse(localStorage.getItem('habibizza-demo') ?? '{}'); w.soldOutProducts = [x]; localStorage.setItem('habibizza-demo', JSON.stringify(w)) }, id)
  await omar.bringToFront(); await tab(omar, 'Basket').click()
  await expect(omar.getByText('We just ran out of this. Ask Lina to change it.')).toBeVisible()
  await expect(button(omar, 'Send to kitchen')).toBeDisabled()
  await lina.bringToFront(); await expect(lina.getByText('We just ran out of this. Please change it.')).toBeVisible()
  await button(lina, 'Remove').click()
  await omar.bringToFront(); await expect(button(omar, 'Send to kitchen')).toBeEnabled()
})

test('a payment that fails can be tried again, and a slow one is taken once', async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await send(omar); await approve(context); await omar.bringToFront()
  await demo(omar, 'Fails'); await tab(omar, 'Bill').click(); await pay(omar).click(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('You were not charged.')).toBeVisible()
  expect((await party(omar))?.shares.map((x) => x.status)).toEqual(['LOCKED'])
  await button(omar, 'Pay another way').click()
  expect((await party(omar))?.shares).toEqual([])
  await demo(omar, 'Slow'); await pay(omar).click(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('We are checking your payment.')).toBeVisible()
  // Reloading in the middle keeps waiting; it does not offer to pay again.
  await omar.reload()
  await expect(omar.getByText('We are checking your payment.')).toBeVisible()
  await expect(omar.getByText('All paid').first()).toBeVisible({ timeout: 15_000 })
  expect((await party(omar))?.shares.map((x) => x.status)).toEqual(['PAID'])
})

test('two guests want to pay the same dish: only one can', async ({ context }) => {
  const [omar, lina] = await evening(context, ['Omar', 'Lina']) as [Page, Page]
  await addDish(omar, 'Margherita'); await addDish(lina, 'Diavola'); await send(lina); await approve(context)
  for (const p of [omar, lina]) { await p.bringToFront(); await tab(p, 'Bill').click() }
  await button(lina, /^Margherita/).click() // both have chosen the Margherita now
  await omar.bringToFront(); await pay(omar).click(); await expect(button(omar, 'Confirm payment')).toBeVisible()
  await lina.bringToFront(); await expect(button(lina, /^Margherita.*Being paid/)).toBeDisabled()
  await pay(lina).click(); await button(lina, 'Confirm payment').click()
  await omar.bringToFront(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('All paid').first()).toBeVisible()
  const s = await party(omar), w = await world(omar)
  expect(s?.shares.map((x) => x.items.length)).toEqual([1, 1])
  expect(s?.shares.reduce((n, x) => n + x.amountMinor, 0)).toBe(w.orders.filter((o) => o.sessionId === s?.id).reduce((n, o) => n + o.quote.totalMinor, 0))
})

for (const what of ['paused', 'hidden'] as const) test(`a branch is ${what} while a guest sits there`, async ({ context }) => {
  const [omar] = await evening(context, ['Omar'])
  await addDish(omar, 'Margherita'); await send(omar); await approve(context); await omar.bringToFront(); await addDish(omar, 'Diavola')
  await omar.evaluate((x) => { const w = JSON.parse(localStorage.getItem('habibizza-demo') ?? '{}'); if (x === 'paused') w.settings.paused = true; else w.branches[0].active = false; localStorage.setItem('habibizza-demo', JSON.stringify(w)) }, what)
  await omar.reload(); await tab(omar, 'Basket').click()
  await expect(omar.getByText('The kitchen is closed now. Your basket is safe.')).toBeVisible()
  await expect(button(omar, 'Send to kitchen')).toBeDisabled()
  // Someone who scans the code now hears it before typing a name.
  const late = await context.newPage(); await late.goto('/t/habibi-4'); await expect(late.getByText('The kitchen is closed now, so you cannot order at the moment.')).toBeVisible()
  // What was eaten can still be paid, also after a look at the app.
  await omar.bringToFront(); await omar.goto('/app'); await button(omar, /You sit at table 1.*Back to your table$/).click()
  await tab(omar, 'Bill').click(); await pay(omar).click(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('All paid').first()).toBeVisible()
})

test('every way to pay works in Arabic with large text, from the app', async ({ context }) => {
  const [omar, lina] = await evening(context, ['Omar', 'Lina']) as [Page, Page]
  for (const [p, dish] of [[omar, 'Margherita'], [lina, 'Diavola'], [omar, 'Funghi']] as const) await addDish(p, dish)
  await send(omar); const waiter = await approve(context); await waiter.close()
  // Both windows are one phone to the app, so its settings are changed once.
  await omar.goto('/app/me'); await omar.getByRole('switch', { name: 'Large text' }).click(); await expect(omar.getByRole('switch', { name: 'Large text' })).toBeChecked()
  await omar.goto('/app'); await expect(button(omar, /^Delivery$/)).toHaveAttribute('aria-pressed', 'true'); await button(omar, 'العربية').click()
  for (const p of [omar, lina]) {
    await p.bringToFront(); await p.setViewportSize({ width: 320, height: 640 }); await p.goto('/app'); await button(p, /العودة إلى طاولتك$/).click()
    await expect(p.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(p.locator('html')).toHaveCSS('font-size', '20.8px')
    await p.locator('.tabs').getByRole('button', { name: 'الفاتورة' }).click()
  }
  const till = await context.newPage()
  await till.goto('/dashboard/till?as=cashier'); await till.getByRole('radio', { name: /^Tables/ }).check()
  await till.getByRole('article', { name: 'Table 1', exact: true }).getByRole('button', { name: 'Check out' }).click()
  /** The button shows what is taken, and nothing hangs over the edge of the phone. */
  const press = async (p: Page, label: string) => {
    const n = (await party(p))?.shares.length ?? 0, shown = await pay(p).innerText()
    expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), label).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/p-${label}.png`, fullPage: true })
    await pay(p).click()
    await expect.poll(async () => (await party(p))?.shares.length).toBe(n + 1)
    const share = (await party(p))?.shares[n]
    expect(shown, label).toContain(((share?.amountMinor ?? 0) / 100).toFixed(2))
    if (process.env.SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.SHOTS}/p-${label}-2.png` }) }
  }
  const paid = (p: Page, n: number) => expect.poll(async () => (await party(p))?.shares.filter((x) => x.status === 'PAID').length, { timeout: 15_000 }).toBe(n)
  // One dish shared by two, with Whish.
  await omar.bringToFront()
  await button(omar, /^فونغي|^فطر|^Funghi/).click()
  await omar.locator('.split').getByRole('button', { name: 'Lina' }).click()
  await press(omar, 'shared'); await button(omar, 'أكّد الدفع').click(); await paid(omar, 1)
  // An amount, with the restaurant's Whish code.
  await omar.getByRole('radio', { name: 'مبلغ محدد' }).check(); await omar.getByLabel(/^المبلغ/).fill('3'); await button(omar, 'رمز Whish الخاص بنا').click()
  await press(omar, 'amount')
  await till.bringToFront(); await till.getByRole('dialog').getByRole('button', { name: 'Check', exact: true }).click(); await button(till, /on our Whish/).click(); await button(till, 'Done').click(); await paid(omar, 2)
  // An equal part, then the rest in cash.
  await lina.bringToFront(); await lina.getByRole('radio', { name: 'بالتساوي' }).check(); await press(lina, 'equal'); await button(lina, 'أكّد الدفع').click(); await paid(lina, 3)
  await lina.getByRole('radio', { name: 'أدفع عن الجميع' }).check(); await button(lina, 'نقدًا للنادل').click(); await press(lina, 'cash')
  await till.bringToFront(); await button(till, 'Take cash').click(); await button(till, 'Exact').click(); await button(till, 'Take the cash').click(); await button(till, 'Done').click(); await paid(lina, 4)
  await lina.bringToFront(); await expect(lina.getByText('دُفع كل شيء').first()).toBeVisible()
  const s = await party(lina), w = await world(lina)
  expect(s?.shares.map((x) => [x.mode, x.method])).toEqual([['BY_ITEM', 'WHISH'], ['AMOUNT', 'WHISH_QR'], ['EQUAL', 'WHISH'], ['FULL', 'CASH_AT_TABLE']])
  expect(s?.shares.reduce((n, x) => n + x.amountMinor, 0)).toBe(w.orders.filter((o) => o.sessionId === s?.id).reduce((n, o) => n + o.quote.totalMinor, 0))
})
