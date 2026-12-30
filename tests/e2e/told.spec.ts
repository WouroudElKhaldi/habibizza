import type { Page } from '@playwright/test'
import { button, expect, sitDown, test, world } from './help'

/** What a screen reader is told: exactly one radio is on, and it is the one that was pressed. */
async function choose(page: Page, group: string[], name: string) {
  await page.getByRole('radio', { name, exact: true }).click()
  for (const n of group) await expect(page.getByRole('radio', { name: n, exact: true })).toBeChecked({ checked: n === name })
}

test('a sheet is a dialog: the keyboard goes into it, stays there and comes back', async ({ page }) => {
  await page.goto('/app/me')
  const opener = button(page, 'Light or dark'), sheet = page.getByRole('dialog', { name: 'Light or dark' }), inside = () => sheet.evaluate((x) => x.contains(document.activeElement))
  await opener.focus(); await page.keyboard.press('Enter')
  await expect(sheet).toBeFocused()
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) { await page.keyboard.press(key); expect(await inside(), key).toBe(true) }
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('checkout tells a screen reader what is chosen', async ({ page }) => {
  await page.goto('/app/pizza?category=classic')
  await button(page, /^Add to order/).click()
  await button(page, /^Checkout/).click()
  await choose(page, ['Delivery', 'Pickup'], 'Pickup')
  await choose(page, ['Delivery', 'Pickup'], 'Delivery')

  const times = page.getByRole('radio', { name: /^Now, |^\d{1,2}:\d{2}/ })
  await expect(times.first()).toBeChecked()
  const later = await times.nth(1).textContent()
  await choose(page, (await times.allTextContents()), later ?? '')

  await choose(page, ['Whish Money', 'Cash to the rider'], 'Whish Money')
  await choose(page, ['Whish Money', 'Cash to the rider'], 'Cash to the rider')
})

test('the filters tell a screen reader which of them are on', async ({ page }) => {
  await page.goto('/app/pizzas')
  const on = (name: string, yes: boolean) => expect(page.getByRole('button', { name, exact: true, pressed: yes })).toBeVisible()
  for (const name of ['Halal only', 'No meat', 'Spicy', 'Under $12']) {
    await on(name, false)
    await button(page, name).click()
    await on(name, true)
    await button(page, name).click()
    await on(name, false)
  }
  await button(page, 'Classic').click()
  await on('Classic', true)
  await on('Meat', false)
})

test('an ingredient nobody confirmed says so on the phone and at the table, and "Halal only" hides it', async ({ context, page }) => {
  await page.goto('/app')
  await expect.poll(async () => !!(await world(page))).toBe(true)
  // Nothing on the demo menu needs the word of a scholar, so this one restaurant gets marshmallow.
  const id = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('habibizza-demo') ?? 'null')
    const p = w.products.find((x: { slug: string }) => x.slug === 'margherita'), g = p.groups.find((x: { key: string }) => x.key === 'topping')
    g.options.unshift({ ...g.options[0], id: 'opt-marshmallow', key: 'marshmallow', name: ['Marshmallow', 'مارشميلو'] })
    localStorage.setItem('habibizza-demo', JSON.stringify(w))
    return p.id as string
  })
  await page.goto(`/app/build/${id}`)
  await button(page, /^Toppings/).click()
  const option = page.getByRole('checkbox', { name: 'Marshmallow, Not confirmed as halal' })
  await expect(option).toContainText('Halal not confirmed')
  await option.click()
  await expect(option).toBeChecked()
  await expect(page.getByLabel('Not confirmed as halal', { exact: true }).first()).toBeVisible()

  const [guest] = await sitDown(context, 'habibi-4', ['Rana'])
  if (!guest) throw new Error('no guest')
  await guest.getByLabel('Search the menu').fill('Margherita')
  await button(guest, 'Add Margherita').click()
  await expect(guest.getByRole('button', { name: /Marshmallow/ })).toContainText('Halal not confirmed')

  await page.goto('/app/pizzas')
  await button(page, 'Halal only').click()
  await page.goto(`/app/build/${id}`)
  await button(page, /^Toppings/).click()
  await expect(page.getByText(/Hidden choices, not halal or not confirmed: \d+/)).toBeVisible()
  await expect(option).toHaveCount(0)
})

test('the code on a table tells how many are there, never who', async ({ context }) => {
  await sitDown(context, 'habibi-4', ['Rana', 'Fadi'])
  const look = await context.newPage()
  await look.goto('/t/habibi-4')
  await expect(look.getByText('2 guests are already here.')).toBeVisible()
  await expect(look.getByLabel('4-digit code')).toBeVisible()
  for (const name of ['Rana', 'Fadi']) await expect(look.getByText(name)).toHaveCount(0)
})
