import { button, expect, sitDown, test } from './help'

test('theme and language stay after a reload, and a category shows only its own dishes', async ({ context }) => {
  const [p] = await sitDown(context, 'habibi-2', ['Nour'])
  if (!p) throw new Error('nobody sat down')
  const html = p.locator('html'), back = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await expect(html).toHaveAttribute('data-theme', 'light')
  const day = await back()

  // From "like this device" to light to dark.
  await button(p, /^Colours: like this device/).click()
  await button(p, /^Colours: light/).click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  expect(await back()).not.toBe(day)
  await button(p, 'العربية').click()
  await expect(html).toHaveAttribute('dir', 'rtl')

  // The dark colour must be there before the page draws anything of its own.
  await p.reload({ waitUntil: 'commit' })
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(html).toHaveAttribute('lang', 'ar')
  await expect(button(p, /^الألوان: داكن/)).toBeVisible()
  await button(p, 'English').click()

  const categories = p.getByRole('list', { name: 'Categories' })
  await expect(categories.getByRole('listitem')).toHaveCount(6)
  await categories.getByRole('button', { name: /^Classic/ }).click()
  await expect(button(p, 'Add Margherita')).toBeVisible()
  await expect(button(p, 'Add Diavola')).toHaveCount(0)
  await p.getByLabel('Search the menu').fill('Diavola')
  await expect(button(p, 'Add Diavola')).toBeVisible()
})
