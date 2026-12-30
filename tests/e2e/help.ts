import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import type { World } from '@hbz/fixtures'

/** Every test also fails when something is said in the console of any of its windows: an error, a warning, a crash or a failed request. */
export const test = base.extend<{ quiet: void }>({
  quiet: [async ({ context }, use) => {
    const said = new Set<string>()
    context.on('console', (m) => { if (['error', 'warning'].includes(m.type())) said.add(`${m.type()} at ${m.page()?.url() ?? ''}: ${m.text().slice(0, 300)}`) })
    context.on('weberror', (e) => said.add(`crash at ${e.page()?.url() ?? ''}: ${e.error().message}`))
    // The browser only says "400" without the address, so the address is noted here.
    context.on('response', (r) => { if (r.status() >= 400) said.add(`${r.status()} ${r.url()}`) })
    // Leaving a page stops what it was still loading. That is no fault.
    context.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') said.add(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`) })
    await use()
    expect([...said], 'said in the console').toEqual([])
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
/** For browsers without a graphics card: pizzas are there, but as still pictures. */
export async function stillPizzas(page: Page) {
  for (const path of ['/app', '/app/pizza?category=lebanese', '/app/build/margherita']) {
    await page.goto(path)
    await expect(page.locator('img[src^="blob:"], img[src^="data:image/png"]').first(), path).toBeVisible()
    await expect(page.locator('canvas'), path).toHaveCount(0)
  }
}
