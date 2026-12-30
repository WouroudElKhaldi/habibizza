import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { record } from '../../src/audit.ts'
import { changeSetting, setting, settingKeys } from '../../src/business.ts'
import { Database } from '../../src/database.ts'
import { newId } from '../../src/ids.ts'
import { Limits } from '../../src/limits.ts'
import { emit, pause, Worker, type Handler } from '../../src/outbox.ts'
import { tidy } from '../../src/retention.ts'
import { settings as seeded } from '../../prisma/seed-base.ts'
import { freshDatabase, mark, marksIn } from './database.ts'

let url: string, db: Database
beforeAll(async () => { url = await freshDatabase('base_work'); db = new Database(url) })
afterAll(() => db.close())
beforeEach(async () => { await db.apart.outboxEvent.deleteMany(); await db.apart.rateLimit.deleteMany() })
const marks = (key: string) => marksIn(db)(key)

describe('time', () => {
  it('is the same for us and for the database, whatever zone it is set to', async () => {
    const id = randomUUID(), at = new Date()
    await db.apart.outboxEvent.create({ data: { id, type: 'time', payload: {}, createdAt: at } })
    const [row] = await db.apart.$queryRaw<{ apart: number; now: Date }[]>`SELECT abs(extract(epoch FROM now() - created_at))::float8 AS apart, now() AS now FROM outbox_events WHERE id = ${id}::uuid`
    expect(row?.apart).toBeLessThan(60)
    expect(Math.abs((row?.now.getTime() ?? 0) - at.getTime())).toBeLessThan(60_000)
  })
})

describe('a transaction', () => {
  it('saves all or nothing, also across modules', async () => {
    await expect(db.transaction(async () => { await db.transaction((tx) => mark(tx, 'a')); await emit(db, { type: 'test', data: {} }); throw new Error('no') })).rejects.toThrow('no')
    expect([await marks('a'), await db.apart.outboxEvent.count()]).toEqual([0, 0])
  })
  it('runs again when two changes meet', async () => {
    await db.transaction(async (tx) => { await mark(tx, 'left'); await mark(tx, 'right') })
    let runs = 0, holding = 0
    // Each waits until the other one holds its first row, so they always meet, also on a busy computer.
    const both = (first: string, second: string) => db.transaction(async (tx) => { runs++; await mark(tx, first); holding++; await expect.poll(() => holding, { timeout: 5_000 }).toBeGreaterThan(1); await mark(tx, second) })
    await Promise.all([both('left', 'right'), both('right', 'left')])
    expect([await marks('left'), await marks('right')]).toEqual([3, 3])
    expect(runs).toBeGreaterThan(2)
  })
  it('is needed for events and the audit log', async () => {
    await expect(emit(db, { type: 'test', data: {} })).rejects.toThrow('needs the transaction')
    await expect(record(db, { action: 'x', entity: 'y' })).rejects.toThrow('needs the transaction')
  })
})

describe('jobs', () => {
  const lines: { event: string; error?: string }[] = [], worker = (handlers: Record<string, Handler>) => new Worker(db, handlers, (l) => lines.push(l))
  const add = (type = 'test', n = 1) => db.transaction(async () => { for (let i = 0; i < n; i++) await emit(db, { type, data: { i } }) })
  const due = () => db.apart.$executeRaw`UPDATE outbox_events SET next_try_at = now() - interval '1 second'`

  it('are each done once by many workers', async () => {
    await add('test', 60)
    const seen: string[] = [], one = worker({ test: async (job) => { seen.push(job.id) } })
    await Promise.all(Array.from({ length: 6 }, async () => { while ((await one.step()) !== 'empty'); }))
    expect(seen.length).toBe(60)
    expect(new Set(seen).size).toBe(60)
  })
  it('that fail are taken back, wait longer each time, and at last stay visible', async () => {
    await add()
    const w = worker({ test: async (_, tx) => { await mark(tx, 'failing'); throw Object.assign(new Error('mail to +9613000001 refused'), { name: 'MailError' }) } })
    expect(await w.step()).toBe('failed')
    expect(await w.step()).toBe('empty')
    const [first] = await db.apart.outboxEvent.findMany()
    expect(first).toMatchObject({ attempts: 1, lastError: 'MailError', failedAt: null })
    expect((first?.nextTryAt.getTime() ?? 0) - Date.now()).toBeGreaterThan(3_000)
    for (let i = 0; i < 9; i++) { await due(); await w.step() }
    await due()
    expect(await w.step()).toBe('empty')
    expect((await db.apart.outboxEvent.findMany())[0]).toMatchObject({ attempts: 10, publishedAt: null, failedAt: expect.any(Date) as Date })
    expect(lines.at(-1)?.event).toBe('job-gave-up')
    expect(JSON.stringify(lines)).not.toContain('9613000001')
    expect(await marks('failing')).toBe(0)
    expect([1, 2, 5, 30].map(pause)).toEqual([5, 10, 80, 3_600])
  })
  it('lose nothing and double nothing when the worker is killed in the middle', async () => {
    await add('slow', 3)
    const child = spawn(process.execPath, [path.join(import.meta.dirname, 'killed-worker.ts')], { env: { ...process.env, DATABASE_URL: url }, stdio: ['ignore', 'pipe', 'inherit'] })
    // It says so when it has done the work of the first job but not yet ticked it off.
    await new Promise<void>((done, fail) => { child.stdout.on('data', (d) => { if (String(d).includes('in the middle')) done() }); child.once('exit', () => fail(new Error('ended too early'))) })
    expect(await marks('slow')).toBe(0)
    const gone = new Promise((done) => child.once('exit', done))
    child.kill('SIGKILL')
    await gone
    const w = worker({ slow: async (_, tx) => { await mark(tx, 'slow') } })
    // PostgreSQL notices the closed line within a moment and gives the job back.
    await expect.poll(async () => { await w.step(); return db.apart.outboxEvent.count({ where: { publishedAt: null } }) }, { timeout: 15_000 }).toBe(0)
    expect(await marks('slow')).toBe(3)
  })
  it('start at once when a worker is waiting', async () => {
    let at = 0
    const w = worker({ test: async () => { at = Date.now() } })
    await w.start()
    await new Promise((r) => setTimeout(r, 300))
    const asked = Date.now()
    await add()
    await expect.poll(() => at).toBeGreaterThan(0)
    await w.stop()
    expect(at - asked).toBeLessThan(1_000)
  })
  it('that are old are tidied up with the messages of last year, those that gave up stay', async () => {
    await add('test', 3)
    const [a, b] = await db.apart.outboxEvent.findMany()
    await db.apart.$executeRaw`UPDATE outbox_events SET published_at = now() - interval '31 days' WHERE id = ${a?.id}::uuid`
    await db.apart.$executeRaw`UPDATE outbox_events SET failed_at = now() - interval '31 days' WHERE id = ${b?.id}::uuid`
    const userId = newId(), message = (days: number) => ({ id: newId(), channel: 'IN_APP' as const, type: 'order.READY', title: 'x', body: 'x', dedupeKey: `test:${days}`, createdAt: new Date(Date.now() - days * 864e5) })
    await db.apart.user.create({ data: { id: userId, email: 'last-year@example.com', notifications: { createMany: { data: [message(364), message(367)] } } } })
    await tidy(db)
    expect((await db.apart.notification.findMany({ where: { userId } })).map((m) => m.dedupeKey)).toEqual(['test:364'])
    expect((await db.apart.outboxEvent.findMany()).map((e) => e.id)).not.toContain(a?.id)
    expect(await db.apart.outboxEvent.count()).toBe(2)
  })
})

it('limits refuse after the last allowed try, for this person only, and keep no address', async () => {
  const limits = new Limits(db), hit = (who: string) => limits.hit('login', who, 5, 3_600)
  const all = await Promise.allSettled(Array.from({ length: 12 }, () => hit('203.0.113.7')))
  expect(all.filter((r) => r.status === 'fulfilled').length).toBe(5)
  await expect(hit('203.0.113.7')).rejects.toMatchObject({ code: 'RATE_LIMITED', details: { retryAfter: expect.any(Number) as number } })
  await hit('203.0.113.8')
  expect(JSON.stringify(await db.apart.rateLimit.findMany())).not.toContain('203.0')
})

describe('business settings', () => {
  beforeAll(() => db.apart.setting.createMany({ data: Object.entries(seeded).map(([key, value]) => ({ key, value })) }))
  it('are the same as in the seed, and all of them are readable', async () => {
    expect([...settingKeys].sort()).toEqual(Object.keys(seeded).sort())
    for (const key of settingKeys) expect(await setting(db, key)).toEqual(seeded[key])
  })
  it('change with a version and leave a trace without private text', async () => {
    await changeSetting(db, 'tables.payAt', 'BEFORE', 1)
    expect(await setting(db, 'tables.payAt')).toBe('BEFORE')
    await expect(changeSetting(db, 'tables.payAt', 'END', 1)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' })
    await expect(changeSetting(db, 'tables.payAt', 'NEVER', 2)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
    await changeSetting(db, 'payments.whishQrText', 'my-own-account', 1)
    const log = await db.apart.auditLog.findMany({ orderBy: { id: 'asc' } })
    expect(log.map((l) => [l.action, l.entityId, l.changes])).toEqual([['setting.changed', 'tables.payAt', { from: 'END', to: 'BEFORE' }], ['setting.changed', 'payments.whishQrText', { from: '(hidden)', to: '(hidden)' }]])
  })
  it('the audit log hides personal data in any depth', async () => {
    await db.transaction(() => record(db, { action: 'user.changed', entity: 'user', changes: { phone: { from: '+9613000001', to: '+9613000002' }, address: { street: 'Hidden Street' }, isActive: false, fullName: 'Test Person', status: 'ACTIVE' } }))
    const [last] = await db.apart.auditLog.findMany({ where: { action: 'user.changed' } })
    expect(JSON.stringify(last)).not.toMatch(/961300|Hidden Street|Test Person/)
    expect(last?.changes).toMatchObject({ isActive: false, status: 'ACTIVE' })
  })
})
