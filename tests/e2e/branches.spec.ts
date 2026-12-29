import { button, expect, test, world } from './help'

test.use({ viewport: { width: 1366, height: 800 } })

test('the owner adds a branch, and every branch keeps its own things', async ({ page: p }) => {
  await p.goto('/dashboard/branches?as=owner')
  const card = (name: string) => p.locator('.branch-grid > *', { has: p.getByRole('heading', { name, exact: true }) })
  await expect(card('Beirut')).toContainText('You are here')
  await button(p, 'Add a branch').click()
  const form = p.getByRole('dialog')
  await form.getByLabel('Name in English').fill('Tripoli')
  await expect(form).toContainText('Another branch has this name.')
  await form.getByLabel('Name in English').fill('Saida')
  await form.getByLabel('Name in Arabic').fill('صيدا')
  await form.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(card('Saida')).toContainText('You are here')
  await expect(card('Saida')).toContainText('Guests do not see this branch yet')

  // Its own settings; Beirut keeps its own.
  const before = (await world(p)).settings.prepMin
  await p.goto('/dashboard/settings')
  await expect(p.getByRole('heading', { name: 'Only in Saida' })).toBeVisible()
  await p.getByLabel('Usual cooking time').fill('33')
  await button(p, 'Save settings').click()
  await expect.poll(async () => { const w = await world(p); return Object.values(w.parts).map((x) => x.settings.prepMin) }).toContain(33)
  expect((await world(p)).settings.prepMin).toBe(before)

  // Hidden until the owner shows it.
  await p.goto('/contact')
  const where = p.getByRole('group', { name: 'Choose a branch' })
  await expect(where.getByRole('button')).toHaveCount(3)
  await p.goto('/dashboard/branches')
  await card('Saida').getByRole('button', { name: 'Edit' }).click()
  await form.getByText('Show it to guests').click()
  await form.getByRole('button', { name: 'Save' }).click()
  await p.goto('/contact')
  await where.getByRole('button', { name: /Saida/ }).click()
  await expect(p.getByRole('heading', { name: 'Where we are in Saida' })).toBeVisible()

  // The switch in the top bar changes what the staff screens show.
  await p.goto('/dashboard/tables')
  await button(p, /^Branch: Saida/).click()
  await form.getByRole('button', { name: /Tripoli/ }).click()
  await expect(button(p, /^Branch: Tripoli/)).toBeVisible()
})

test('someone from one branch sees only that one', async ({ page: p }) => {
  await p.goto('/dashboard/waiter?as=waiter&branch=tripoli')
  await expect(p.locator('.top-branch')).toHaveText('Tripoli')
  await expect(button(p, /^Branch:/)).toHaveCount(0)
  await p.goto('/dashboard/waiter?as=waiter&branch=beirut')
  await expect(p.locator('.top-branch')).toHaveText('Beirut')
})
