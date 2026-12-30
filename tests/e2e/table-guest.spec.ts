import type { BrowserContext, Page } from '@playwright/test'
import { addDish, button, expect, sitDown, tab, test, world } from './help'

const party = async (p: Page) => Object.values((await world(p)).sessions).find((s) => s.guests[0]?.name === 'Omar')
async function send(context: BrowserContext, p: Page) {
  await p.bringToFront(); await tab(p, 'Basket').click(); await button(p, 'Send to kitchen').click(); await expect(p.getByText('Our dishes')).toBeVisible()
  const waiter = await context.newPage()
  await waiter.goto('/dashboard/waiter?as=waiter')
  await button(waiter, /^Table 1: approve the first round/).click()
  await button(waiter, 'Yes, send').click()
  await expect.poll(async () => (await party(waiter))?.approved).toBe(true)
  return waiter
}
const pay = (p: Page) => p.locator('.page > .ui-button')

test('large text for somebody who scanned the code, and it stays', async ({ context }) => {
  const [omar] = await sitDown(context, 'habibi-1', ['Omar']) as [Page]
  await omar.setViewportSize({ width: 320, height: 640 })
  await button(omar, 'Large text').click()
  await expect(omar.locator('html')).toHaveCSS('font-size', '20.8px')
  await omar.reload()
  await expect(button(omar, 'Large text')).toHaveAttribute('aria-pressed', 'true')
  await expect(omar.locator('html')).toHaveCSS('font-size', '20.8px')
  expect(await omar.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await button(omar, 'Large text').click()
  await expect(omar.locator('html')).toHaveCSS('font-size', '16px')
  await button(omar, 'Help').click()
  await expect(omar.getByText('Open today: all day')).toBeVisible()
  await expect(omar.getByRole('link', { name: /^Call us/ })).toBeVisible()
})

test('pork is said in our dishes, on the bill and on the receipt, and the receipt says how it was paid', async ({ context }) => {
  const [omar] = await sitDown(context, 'habibi-1', ['Omar']) as [Page]
  await addDish(omar, 'Prosciutto e rucola'); await addDish(omar, 'Margherita')
  await tab(omar, 'Basket').click(); await button(omar, 'One more').last().click()
  const waiter = await send(context, omar)
  await omar.bringToFront()
  await expect(omar.locator('.round li').filter({ hasText: 'Prosciutto' })).toContainText('Not halal · pork')
  await expect(omar.locator('.round li').filter({ hasText: 'Margherita' }).first()).not.toContainText('halal')
  await tab(omar, 'Bill').click()
  await expect(omar.locator('.bill-items li').filter({ hasText: 'Prosciutto' })).toContainText('Not halal · pork')
  await omar.getByRole('radio', { name: '10%' }).check()
  await pay(omar).click(); await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('All paid').first()).toBeVisible()
  await waiter.bringToFront()
  await waiter.getByRole('radio', { name: 'Bill' }).check(); await button(waiter, 'All paid: close the table').click()
  await omar.bringToFront()
  const paper = omar.getByRole('article', { name: 'Receipt' }), s = await party(omar), share = s?.shares[0]
  await expect(paper).toContainText('Not halal · pork')
  await expect(paper).toContainText(/2 ×\s*Margherita/)
  await expect(paper).toContainText('You paidWhish')
  await expect(paper).toContainText(`$${(((share?.amountMinor ?? 0) + (share?.tipMinor ?? 0)) / 100).toFixed(2)}`)
  await expect(button(omar, 'Print or save the receipt')).toBeVisible()
})

test('a payment that nobody confirmed for ten minutes is not offered any more', async ({ context }) => {
  const [omar] = await sitDown(context, 'habibi-1', ['Omar']) as [Page]
  await addDish(omar, 'Margherita'); await send(context, omar)
  await omar.bringToFront(); await omar.clock.install(); await tab(omar, 'Bill').click(); await pay(omar).click()
  await expect(button(omar, 'Confirm payment')).toBeVisible()
  await omar.clock.fastForward('10:30')
  await expect(omar.getByText('This part is free for the others again.')).toBeVisible()
  await expect(button(omar, 'Confirm payment')).toBeHidden()
  await button(omar, 'Back to the bill').click()
  await expect(omar.getByText('How do you want to pay?')).toBeVisible()
  expect((await party(omar))?.shares).toEqual([])
})

test('a payment that another window writes over is not asked for a second time', async ({ context }) => {
  const [omar] = await sitDown(context, 'habibi-1', ['Omar']) as [Page]
  await addDish(omar, 'Margherita'); const waiter = await send(context, omar)
  await omar.bringToFront(); await tab(omar, 'Bill').click(); await pay(omar).click(); await expect(button(omar, 'Confirm payment')).toBeVisible()
  const before = await omar.evaluate(() => localStorage.getItem('habibizza-demo') ?? '')
  await button(omar, 'Confirm payment').click()
  await expect(omar.getByText('All paid').first()).toBeVisible()
  // Two windows that save at the same moment: the later one still had the restaurant from before the payment.
  await waiter.evaluate((x) => localStorage.setItem('habibizza-demo', x), before)
  await expect(omar.getByText('Paying…')).toBeVisible()
  await expect(button(omar, 'Confirm payment')).toBeHidden()
  await expect(omar.getByText('All paid').first()).toBeVisible()
  expect((await party(omar))?.shares.map((x) => x.status)).toEqual(['PAID'])
})
