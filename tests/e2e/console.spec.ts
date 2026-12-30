import type { BrowserContext, Page } from '@playwright/test'
import { addDish, button, expect, sitDown, tab, test } from './help'

// Nothing may be said in the console. help.ts listens in every test; here every page is opened once, in both languages. A new page only needs a line in `pages`.
type Lang = 'en' | 'ar'
type Group = { name: string; /** Before the first page opens. */ speak: (c: BrowserContext, lang: Lang) => Promise<unknown>; pages: string[] }
const groups: Group[] = [
  {
    name: 'phone app',
    speak: (c, lang) => c.addInitScript((lang) => { const me = JSON.parse(localStorage.getItem('habibizza-me-4') ?? '{}'); localStorage.setItem('habibizza-me-4', JSON.stringify({ ...me, lang })) }, lang),
    pages: ['/app', '/app/menu', '/app/pizza?category=classic', '/app/pizza?id=diavola', '/app/pizza?id=nothing-here', '/app/pizzas', '/app/pizzas?category=sides', '/app/search', '/app/build/margherita', '/app/build/nothing-here', '/app/checkout', '/app/orders', '/app/order/nothing-here', '/app/pay/nothing-here', '/app/me', '/app/messages', '/app/help', '/app/restaurant'],
  },
  {
    name: 'table page',
    speak: (c, lang) => c.addInitScript((lang) => sessionStorage.setItem('hbz-lang', lang), lang),
    pages: ['/t/habibi-4', '/t/nothing-here'],
  },
]
for (const { name, speak, pages } of groups) for (const lang of ['en', 'ar'] as const) test(`${name}, ${lang}: every page opens in silence`, async ({ context, page }) => {
  test.setTimeout(30_000 + pages.length * 10_000)
  await speak(context, lang)
  for (const path of pages) {
    await page.goto(path)
    await expect(page.locator('html'), path).toHaveAttribute('lang', lang)
    // Pictures, fonts and the first moving pizza also come in silence.
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(700)
  }
})

test('phone app: customise, order, pay and every sheet in silence', async ({ page }) => {
  await page.goto('/app/build/margherita')
  for (const step of ['Crust', 'Sauce', 'Cheese', 'Toppings', 'Finishing', 'Take off', 'Size']) await button(page, new RegExp(`^${step}`)).click()
  await button(page, 'Surprise me').click()
  await button(page, 'Details and allergens').click(); await button(page, 'Close').first().click()
  await button(page, /^Add/).last().click()
  await page.goto('/app/pizza?category=lebanese')
  await button(page, 'Change the crust').click(); await button(page, 'Close').first().click()
  await button(page, /^Add to order/).click()
  await button(page, /^Checkout/).click()
  await page.getByRole('radio', { name: 'Whish Money' }).click()
  await button(page, /^Continue to pay/).click()
  await button(page, 'Approve in Whish (demo)').click()
  await expect(page).toHaveURL(/\/order\//, { timeout: 15_000 })
  await page.waitForTimeout(3000)
  await page.goto('/app/me')
  await button(page, 'Demo controls').click()
})

test('table page: order, pay and every sheet in silence', async ({ context }) => {
  const [p] = await sitDown(context, 'habibi-4', ['Rana'])
  if (!p) throw new Error('no guest')
  await button(p, 'Help').click(); await button(p, 'Close').first().click()
  await addDish(p, 'Margherita')
  await tab(p, 'Basket').click(); await button(p, 'Send to kitchen').click()
  await expect(p.locator('.sending')).toHaveCount(0, { timeout: 15_000 })
  for (const t of ['Bill', 'Orders', 'Menu']) await tab(p, t).click()
  await p.waitForTimeout(1000)
})
