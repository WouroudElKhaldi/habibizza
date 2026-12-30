// An empty PostgreSQL, the example restaurant, the server and the website, all new and only for these tests. Playwright starts and stops it.
import { spawn } from 'node:child_process'
import { mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { giveAccounts, newAccounts } from '../../apps/api/prisma/local-staff.ts'
import { api, DATABASE, endLeftovers, localPasswords, localUrl, migrate, setUpUsers, startServer } from '../../apps/api/prisma/server.ts'
import { Database } from '../../apps/api/src/database.ts'
import { hashPassword, seal } from '../../apps/api/src/modules/auth/secrets.ts'
import { secretUse } from '../../apps/api/src/modules/auth/staff.ts'
import { handoverCode } from '../../apps/api/src/modules/orders/view.ts'
import { readSettings } from '../../apps/api/src/settings.ts'
import { accountsFile, API, DATABASE_PORT, folder, SITE } from './places.ts'

const root = path.resolve(import.meta.dirname, '../..'), website = path.join(root, 'apps/dashboard'), url = localUrl('app', DATABASE_PORT)
const env = { ...process.env, NODE_ENV: 'development', DATABASE_URL: url, PORT: new URL(API).port, PUBLIC_API_URL: API, DASHBOARD_ORIGIN: SITE, MEDIA_DIR: path.join(folder, 'media') } as const
const run = (args: string[], cwd: string, more: Record<string, string> = {}, log: 'inherit' | number = 'inherit') => {
  const child = spawn(process.execPath, args, { cwd, env: { ...env, ...more }, stdio: ['ignore', log, log] })
  process.on('exit', () => child.kill())
  return child
}

// Playwright stops everything by force. What is left of the last database still holds its files.
endLeftovers(DATABASE_PORT)
rmSync(path.join(folder, 'postgres'), { recursive: true, force: true })
mkdirSync(folder, { recursive: true })
const { stop: endDatabase } = await startServer(path.join(folder, 'postgres'), DATABASE_PORT, true)
await setUpUsers(localUrl('postgres', DATABASE_PORT, 'postgres'), DATABASE, localPasswords)
await migrate(localUrl('migrate', DATABASE_PORT))
await new Promise<void>((done, no) => run(['prisma/seed.ts', 'demo'], api).on('exit', (code) => (code ? no(new Error('The example restaurant could not be made')) : done())))

const { keys } = readSettings(env), db = new Database(url), accounts = newAccounts()
await giveAccounts(db, keys, SITE, accounts)
// The owner normally chooses a password alone. Here nobody is there to do it.
const owner = await db.q.user.findFirstOrThrow({ where: { roles: { some: { role: { key: 'owner' } } } }, select: { id: true } })
await db.q.user.update({ where: { id: owner.id }, data: { passwordHash: await hashPassword(accounts.password), mfaSecretEnc: seal(keys, secretUse(owner.id), accounts.secret), emailVerifiedAt: new Date() } })
// The order that waits for an answer is refused by itself after ten minutes. A slow computer gets longer.
await db.q.branch.updateMany({ data: { acceptTimeoutMin: 60 } })
// The customer reads these four digits in the app. The tests have no phone.
const waiting = await db.q.order.findFirstOrThrow({ where: { status: 'PENDING', source: 'APP' }, select: { id: true } })
writeFileSync(accountsFile, JSON.stringify({ password: accounts.password, secret: accounts.secret, door: handoverCode(keys, waiting.id) }))
await db.close()

// A line for every request would hide the results. They are in the file when something failed.
const server = run(['src/main.ts'], api, {}, openSync(path.join(folder, 'server.log'), 'w'))
for (let i = 0; !(await fetch(`${API}/v1/health/ready`).then((r) => r.ok, () => false)); i++) {
  if (i > 120 || server.exitCode !== null) throw new Error('The server did not start')
  await new Promise((done) => setTimeout(done, 250))
}
// Its own folder for what Next makes: two copies of one website cannot share it.
const made = '.next/e2e-server', config = '.next/e2e-server.tsconfig.json'
mkdirSync(path.join(website, '.next'), { recursive: true })
writeFileSync(path.join(website, config), JSON.stringify({ extends: '../tsconfig.json', include: ['../next-env.d.ts', '../src'] }))
run([path.join(root, 'node_modules/next/dist/bin/next'), 'dev', '-p', new URL(SITE).port], website, { NEXT_PUBLIC_API_URL: `${SITE}/v1`, API_ORIGIN: API, NEXT_FOLDER: made, NEXT_TSCONFIG: config })

const stop = async () => { await endDatabase(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
