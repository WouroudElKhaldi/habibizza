import { button, expect, test, world } from './help'

test('a link opens its dish by short name or by id, and an unknown one says so', async ({ page }) => {
  await page.goto('/app')
  await expect.poll(async () => !!(await world(page))).toBe(true)
  const id = (await world(page)).products.find((p) => p.slug === 'diavola')?.id ?? ''
  expect(id).not.toBe('')
  for (const name of ['diavola', id]) for (const link of [`/app/pizza?id=${name}`, `/app/build/${name}`]) {
    await page.goto(link)
    await expect(page.getByRole('heading', { name: 'Diavola', exact: true }), link).toBeVisible()
  }
  for (const link of ['/app/pizza?id=nothing-here', '/app/build/nothing-here']) {
    await page.goto(link)
    await expect(page.getByText('This one is not on the menu'), link).toBeVisible()
    await expect(button(page, /^Add/), link).toHaveCount(0)
    await button(page, 'Back to menu').click()
    await expect(page).toHaveURL(/\/app\/menu$/)
  }

  // Whatever the link said, the basket keeps the id: that is what the kitchen and the server know.
  await page.goto('/app/pizza?id=diavola')
  await button(page, /^Add to order/).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('habibizza-me-4') ?? '{}').basket?.map((l: { pick: { productId: string } }) => l.pick.productId))).toEqual([id])
})
