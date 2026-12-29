import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import type { World } from '@hbz/fixtures'

/** Every test also fails on a console error or a crash in any of its windows. */
export const test = base.extend<{ quiet: void }>({
  quiet: [async ({ context }, use) => {
    const wrong: string[] = []
    context.on('console', (m) => { if (m.type() === 'error') wrong.push(`${m.page()?.url() ?? ''}: ${m.text().slice(0, 300)}`) })
    context.on('weberror', (e) => wrong.push(`${e.page()?.url() ?? ''}: ${e.error().message}`))
    await use()
    expect([...new Set(wrong)], 'errors in the console').toEqual([])
  }, { auto: true }],
})
export { expect }

export const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name })
export const tab = (p: Page, name: string) => p.locator('.tabs').getByRole('button', { name })
/** Reads the shared restaurant. The tests only look at it; every change goes through the screens. */
export const world = (p: Page): Promise<World> => p.evaluate(() => JSON.parse(localStorage.getItem('habibizza-demo') ?? 'null') as never)

/** A window per person. The first one opens the table, the others need its code. */
export async function sitDown(context: BrowserContext, token: string, names: string[]) {
  const pages: Page[] = []
  let code = ''
  for (const name of names) {
    const p = await context.newPage()
    await p.goto(`/t/${token}`)
    await p.getByLabel('Your name').fill(name)
    if (code) { await p.getByLabel('4-digit code').fill(code); await button(p, 'Join the table').click() } else await button(p, 'Open the table').click()
    await expect(p.locator('.party')).toBeVisible()
    if (!code) await expect.poll(async () => { code = Object.values((await world(p)).sessions).find((s) => s.guests[0]?.name === name)?.code ?? ''; return code }).toMatch(/^\d{4}$/)
    pages.push(p)
  }
  return pages
}
export async function addDish(p: Page, name: string) {
  await p.bringToFront()
  await tab(p, 'Menu').click()
  await p.getByLabel('Search the menu').fill(name)
  await button(p, `Add ${name}`).click()
  await p.locator('.buy').getByRole('button', { name: /^Add/ }).click()
  await expect(p.locator('.buy')).toBeHidden()
}
