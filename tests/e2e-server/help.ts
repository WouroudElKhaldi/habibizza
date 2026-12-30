import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import { totp } from '../../apps/api/src/modules/auth/secrets.ts'
import { accountsFile, SITE } from './places.ts'

export const accounts = () => JSON.parse(readFileSync(accountsFile, 'utf8')) as { password: string; secret: string; door: string }
const codeNow = () => totp(Buffer.from(accounts().secret, 'base64'), Math.floor(Date.now() / 30_000))

type Help = {
  /** A window of its own, like another person at another computer. */
  open: () => Promise<Page>
  /** One answer that the test wants to be refused, at exactly this address. Everything else in the console fails the test. */
  refused: (status: number, path: string) => void
}
export const test = base.extend<Help & { heard: { said: Set<string>; wanted: Set<string> } }>({
  heard: [async ({}, use) => {
    const heard = { said: new Set<string>(), wanted: new Set<string>() }
    await use(heard)
    expect([...heard.said].filter((x) => !heard.wanted.has(x)), 'said in the console').toEqual([])
    expect([...heard.wanted].filter((x) => !heard.said.has(x)), 'was not refused').toEqual([])
  }, { auto: true }],
  refused: async ({ heard }, use) => { await use((status, path) => { heard.wanted.add(`${status} ${SITE}${path}`) }) },
  open: async ({ browser, heard: { said } }, use) => {
    const contexts: { close: () => Promise<void> }[] = []
    await use(async () => {
      const context = await browser.newContext()
      contexts.push(context)
      // The map pictures come from somebody else. The tests must not need them, nor use them up.
      await context.route(/openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }))
      context.on('console', (m) => {
        if (!['error', 'warning'].includes(m.type())) return
        // The browser writes this line itself for every refused answer. Below it is noted with its status and address.
        const status = /^Failed to load resource: the server responded with a status of (\d+)/.exec(m.text())?.[1]
        said.add(status ? `${status} ${m.location().url}` : `${m.type()} at ${m.page()?.url() ?? ''}: ${m.text().slice(0, 300)}`)
      })
      context.on('weberror', (e) => said.add(`crash at ${e.page()?.url() ?? ''}: ${e.error().message}`))
      context.on('response', (r) => { if (r.status() >= 400) said.add(`${r.status()} ${r.url()}`) })
      // Leaving a page stops what it was still loading. That is no fault.
      context.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') said.add(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`) })
      return context.newPage()
    })
    for (const c of contexts) await c.close()
  },
})
export { expect }

export const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name })
export const toast = (p: Page, text: string | RegExp) => expect(p.getByText(text).first()).toBeVisible()

export async function password(p: Page, who: string, word: string) {
  await p.getByLabel('Email').fill(`${who}@example.com`)
  await p.getByLabel('Password', { exact: true }).fill(word)
  await button(p, 'Sign in').click()
}
/** The two steps that everybody does by hand: the password, then the six digits. One person can use the same digits only once. */
export async function signIn(p: Page, who: string, page: string) {
  await p.goto(`/dashboard/${page}`)
  await password(p, who, accounts().password)
  await p.getByLabel('Code').fill(codeNow())
  await button(p, 'Continue').click()
  await expect(button(p, /^Signed in as/)).toBeVisible()
  return p
}
