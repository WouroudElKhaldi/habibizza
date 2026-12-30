// pnpm staff        the example restaurant on this computer, and how its people sign in
// pnpm staff code   the six digits of now, for everybody except the owner, who uses a real authenticator app
import { execFileSync } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { Database } from '../src/database.ts'
import { welcomeLink } from '../src/modules/access/people.ts'
import { hashPassword, newTotpSecret, seal, totp, type Keys } from '../src/modules/auth/secrets.ts'
import { secretUse } from '../src/modules/auth/staff.ts'
import { readSettings } from '../src/settings.ts'

export type Accounts = { password: string; pin: string; secret: string; people: { email: string; name: string; job: string }[] }
/** Made on this computer, for this computer. Nothing of it is in the repository. */
export const newAccounts = (): Accounts => ({ password: `pizza ${randomBytes(4).toString('hex')} oven`, pin: Array.from({ length: 6 }, () => randomInt(10)).join(''), secret: newTotpSecret().toString('base64'), people: [] })
export const codeNow = (a: Accounts, now = Date.now()) => totp(Buffer.from(a.secret, 'base64'), Math.floor(now / 30_000))
export const isLocal = (url: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)

/** Gives the people of the example a way in. Whoever has a password already keeps it. The owner gets a link instead and chooses alone. */
export async function giveAccounts(db: Database, keys: Keys, dashboard: string, a: Accounts) {
  const staff = await db.q.user.findMany({ where: { kind: 'STAFF', email: { endsWith: '@example.com' } }, orderBy: { createdAt: 'asc' }, include: { staffProfile: true, roles: { include: { role: true } } } })
  const isOwner = (u: (typeof staff)[number]) => u.roles.some((r) => r.role.key === 'owner'), owner = staff.find(isOwner)
  const passwordHash = await hashPassword(a.password), pinHash = await hashPassword(a.pin), known = new Set(a.people.map((p) => p.email))
  for (const u of staff) {
    if (isOwner(u) || u.passwordHash || !u.email) continue
    await db.transaction(async (tx) => {
      await tx.user.update({ where: { id: u.id }, data: { passwordHash, mfaSecretEnc: seal(keys, secretUse(u.id), a.secret), emailVerifiedAt: u.emailVerifiedAt ?? new Date() } })
      await tx.staffProfile.update({ where: { userId: u.id }, data: { pinHash } })
    })
    if (!known.has(u.email)) a.people.push({ email: u.email, name: u.fullName ?? '', job: u.staffProfile?.jobTitle ?? '' })
  }
  return { accounts: a, ownerLink: owner && !owner.passwordHash ? welcomeLink(keys, dashboard, owner) : undefined }
}

if (import.meta.main) {
  const settings = readSettings(process.env), file = path.resolve(import.meta.dirname, '../../../infra/local/staff.json')
  if (settings.production || !isLocal(settings.databaseUrl)) throw new Error('Not done: these accounts are only for the example on this computer')
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Accounts : undefined
  if (process.argv[2] === 'code') console.log(saved ? `${codeNow(saved)}   (good for ${30 - Math.floor(Date.now() / 1000) % 30} more seconds)` : 'No accounts yet. First: pnpm staff')
  else {
    const db = new Database(settings.databaseUrl)
    try {
      if (!await db.q.restaurant.findFirst({ select: { id: true } })) {
        console.log('The first start: filling the example restaurant. This takes a moment.')
        for (const seed of ['base', 'catalogue', 'demo']) execFileSync(process.execPath, [path.join(import.meta.dirname, 'seed.ts'), seed], { env: { ...process.env, DATABASE_URL: settings.databaseUrl }, stdio: ['ignore', 'ignore', 'inherit'] })
      }
      // The website shows the contact of the owner, not the made-up one of the example. What somebody changed in Settings stays.
      registerHooks({ resolve: (name, context, next) => { try { return next(name, context) } catch (e) { if (name.startsWith('.')) return next(`${name}.ts`, context); throw e } } })
      const { contactPhone, contactEmail } = (await import('../../../packages/fixtures/src/seed.ts')).emptyWorld().settings
      await db.q.branch.updateMany({ where: { phone: { startsWith: '+9610000001' } }, data: { phone: contactPhone.replace(/[^+\d]/g, ''), email: contactEmail } })
      const { accounts, ownerLink } = await giveAccounts(db, settings.keys, settings.dashboardOrigin, saved ?? newAccounts())
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify(accounts, null, 1))
      const wide = Math.max(0, ...accounts.people.map((p) => p.email.length))
      if (process.argv[2] !== 'quiet') {
        console.log(`\nStaff of the example. Password: ${accounts.password}   PIN on a paired tablet: ${accounts.pin}`)
        for (const p of accounts.people) console.log(`  ${p.email.padEnd(wide)}  ${p.job}`)
        console.log('  The code of the second step: pnpm staff code\n')
      } else console.log('How the example staff signs in: pnpm staff')
      if (ownerLink) console.log(`You are the owner. Open this link within 24 hours, choose a password, then scan the code with an authenticator app:\n${ownerLink}\n`)
    } finally { await db.close() }
  }
}
