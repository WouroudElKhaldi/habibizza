import { addDish, button, expect, sitDown, tab, test, world } from './help'

test('Undo can be pressed right after a dish was added, while the other message still shows', async ({ context }) => {
  const [p] = await sitDown(context, 'habibi-4', ['Rana'])
  if (!p) throw new Error('no guest')
  for (const width of [320, 1024]) {
    await p.setViewportSize({ width, height: 800 })
    await addDish(p, 'Margherita')
    await tab(p, 'Basket').click()
    await button(p, 'Send to kitchen').click()
    // Both are there, and neither lies on the other. The click itself also fails when something covers the button.
    const [note, undo] = [await p.getByText('In the basket.').boundingBox(), await p.locator('.sending').boundingBox()]
    expect(note && undo && note.y + note.height <= undo.y, `at ${width}`).toBe(true)
    await p.locator('.sending').getByRole('button', { name: 'Undo' }).click()
    await expect(p.locator('.sending')).toHaveCount(0)
  }
  expect(Object.values((await world(p)).sessions).find((s) => s.guests[0]?.name === 'Rana')?.rounds).toBe(0)
})

test('a folded phone and one on its side can choose a topping', async ({ page }) => {
  for (const [width, height] of [[327, 327], [667, 375]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/app/build/margherita')
    await button(page, 'Toppings').click()
    const topping = page.getByRole('checkbox', { name: 'Beef pepperoni' })
    await topping.click()
    await expect(topping).toBeChecked()
    await expect(button(page, /^Add/)).toBeInViewport({ ratio: 1 })
  }
})

test('no category name breaks in the middle on the narrowest phones', async ({ page }) => {
  for (const width of [320, 338, 345, 360]) {
    await page.setViewportSize({ width, height: 744 })
    await page.goto('/app/menu')
    const name = page.getByRole('button', { name: /^Lebanese, / }).getByText('Lebanese', { exact: true })
    await expect(name).toBeVisible()
    expect(await name.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size }), `at ${width}`).toBe(1)
  }
})

test('with large text on the narrowest phone, "Take off" and the price of a topping keep their place', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/app/me'); await page.getByRole('switch', { name: 'Large text' }).click()
  await page.goto('/app/build/diavola'); await button(page, 'Take off').click()
  for (const row of await page.getByRole('checkbox', { name: /^No / }).all()) expect(await row.evaluate((x) => [...x.querySelectorAll('*')].every((e) => e.getBoundingClientRect().right <= innerWidth))).toBe(true)
  await page.goto('/t/habibi-1'); await button(page, 'Large text').click()
  await page.getByLabel('Your name').fill('Omar'); await button(page, 'Open the table').click()
  await page.getByLabel('Search the menu').fill('Diavola'); await button(page, 'Add Diavola').click()
  const rows = page.locator('.toppings li > button'); await expect(rows.first()).toBeVisible()
  expect(await rows.evaluateAll((all) => all.filter((x) => (x.querySelector('small')?.getBoundingClientRect().right ?? 0) > x.getBoundingClientRect().right - parseFloat(getComputedStyle(x).paddingRight) + 1).map((x) => x.textContent))).toEqual([])
})
