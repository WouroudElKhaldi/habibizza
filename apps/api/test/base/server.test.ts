import { randomUUID } from 'node:crypto'
import { connect, type AddressInfo } from 'node:net'
import { Controller } from '@nestjs/common'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createClient, type LiveEvent } from '../../../../packages/contracts/src/client.ts'
import { Database } from '../../src/database.ts'
import { DomainError } from '../../src/errors.ts'
import { route, type Input, type Request, type Response, type SignIn } from '../../src/http.ts'
import { newId } from '../../src/ids.ts'
import { Strict } from '../../src/limits.ts'
import { Live } from '../../src/live.ts'
import { emit } from '../../src/outbox.ts'
import { freshDatabase, mark, marksIn } from './database.ts'
import { start } from './start.ts'

let url: string, db: Database
beforeAll(async () => { url = await freshDatabase('base_server'); db = new Database(url) })
afterAll(() => db.close())
beforeEach(async () => { await db.apart.outboxEvent.deleteMany(); await db.apart.rateLimit.deleteMany() })
const marks = (key: string) => marksIn(db)(key)

describe('the server', () => {
  let runs = 0, slow = 0, broken: Error | undefined, allowed = true
  class Orders {
    pay({ params }: Input) {
      return s.db.transaction(async (tx) => {
        runs++
        await mark(tx, 'paid')
        await emit(s.db, { type: 'payment.started', data: { orderId: params['id'] ?? '' } })
        await new Promise((r) => setTimeout(r, slow))
        if (broken) throw broken
        return { paymentId: newId(), status: 'PENDING' }
      })
    }
    theme() { throw new DomainError('NOT_FOUND') }
    events({ params }: Input, req: Request, res: Response) { return s.app.get(Live).stream(req, res, `order:${params['id'] ?? ''}`, async () => allowed) }
  }
  Controller()(Orders)
  route(Orders, 'pay', 'POST /orders/{id}/payments')
  route(Orders, 'theme', 'GET /theme', Strict(3))
  route(Orders, 'events', 'GET /orders/{id}/events')
  const signIn: SignIn = async (req) => { const who = req.headers['x-test-person']; return typeof who === 'string' ? { who: `user:${who}` } : undefined }
  let s: Awaited<ReturnType<typeof start>>
  const order = randomUUID(), body = { paymentMethod: 'WHISH' }
  const pay = (key: string, who = 'a', what: unknown = body) => s.call('POST', `/orders/${order}/payments`, what, { 'x-test-person': who, 'idempotency-key': key })
  beforeAll(async () => { s = await start(url, { controllers: [Orders], signIn, rhythm: { beat: 100, check: 200 } }, { JOBS: 'apart' }) })
  afterAll(() => s.app.close())
  beforeEach(async () => { runs = 0; slow = 0; broken = undefined; allowed = true; await db.apart.setting.deleteMany({ where: { key: 'paid' } }) })

  it('is closed for somebody unknown, and needs a key for work that must not happen twice', async () => {
    expect((await s.call('POST', `/orders/${order}/payments`, body)).status).toBe(401)
    expect((await pay('')).json.error?.details?.fields).toEqual([{ field: 'Idempotency-Key', rule: 'uuid' }])
    expect(runs).toBe(0)
  })
  it('does the work once for 20 requests at the same moment with one key', async () => {
    slow = 300
    const key = randomUUID(), all = await Promise.all(Array.from({ length: 20 }, () => pay(key)))
    const good = all.filter((r) => r.status === 200), others = all.filter((r) => r.status !== 200)
    expect(good.length).toBeGreaterThan(0)
    expect(others.every((r) => r.json.error?.code === 'IDEMPOTENCY_IN_PROGRESS')).toBe(true)
    const later = await pay(key)
    expect([later.status, later.json]).toEqual([200, good[0]?.json])
    expect([runs, await marks('paid'), await db.apart.outboxEvent.count()]).toEqual([1, 1, 1])
  })
  it('refuses the same key with other content, and keeps people apart', async () => {
    const key = randomUUID(), first = await pay(key)
    expect((await pay(key, 'a', { paymentMethod: 'CASH_ON_PICKUP' })).json.error?.code).toBe('IDEMPOTENCY_MISMATCH')
    const other = await pay(key, 'b')
    expect(other.status).toBe(200)
    expect(other.text).not.toBe(first.text)
    expect(runs).toBe(2)
  })
  it.each([['a refusal', new DomainError('BRANCH_CLOSED'), 409], ['a mistake inside', new Error('x'), 500]])('takes everything back after %s, and the same key may try again', async (_, e, status) => {
    broken = e
    const key = randomUUID()
    expect((await pay(key)).status).toBe(status)
    expect([await marks('paid'), await db.apart.outboxEvent.count()]).toEqual([0, 0])
    broken = undefined
    expect((await pay(key)).status).toBe(200)
    expect(await marks('paid')).toBe(1)
  })
  it('counts tries at strict routes for each person', async () => {
    const as = (who: string) => s.call('GET', '/theme', undefined, { 'x-test-person': who })
    expect([await as('x'), await as('x'), await as('x'), await as('x'), await as('y')].map((r) => r.status)).toEqual([404, 404, 404, 429, 404])
  })
  it('works without any worker', async () => {
    expect((await pay(randomUUID())).status).toBe(200)
    expect(await db.apart.outboxEvent.count({ where: { publishedAt: null } })).toBe(1)
  })

  /** Reads a stream until it ends or is left. */
  const listen = async (last?: string) => {
    const stop = new AbortController(), res = await fetch(`${s.base}/orders/${order}/events`, { signal: stop.signal, headers: { 'x-test-person': 'a', ...(last ? { 'last-event-id': last } : {}) } })
    const heard = { text: '', ended: false, status: res.status, type: res.headers.get('content-type'), leave: () => stop.abort() }
    void (async () => { try { for await (const part of res.body ?? []) heard.text += Buffer.from(part).toString() } catch { /* left */ } heard.ended = true })()
    return heard
  }
  /** The user of the server may end its own lines. */
  const breakLine = () => db.apart.$executeRaw`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query LIKE 'LISTEN hbz_events%' AND datname = current_database()`
  const change = (n: number, about = order) => db.transaction(() => emit(db, { type: 'order.updated', about, data: { orderId: about, version: n }, live: [`order:${about}`] }))
  it('tells about a change at once, only about this order, and only when it is saved', async () => {
    const h = await listen()
    expect([h.status, h.type]).toEqual([200, 'text/event-stream; charset=utf-8'])
    await expect(db.transaction(async () => { await emit(db, { type: 'order.updated', data: { version: 99 }, live: [`order:${order}`] }); throw new Error('no') })).rejects.toThrow()
    await change(7, randomUUID())
    const id = await change(1)
    await expect.poll(() => h.text).toContain(`event: order.updated\nid: ${id}\ndata: {"orderId":"${order}","version":1}\n\n`)
    expect(h.text).not.toMatch(/"version":(99|7)/)
    await expect.poll(() => h.text).toContain(': here')
    h.leave()
  })
  it('tells what was missed after a break, without the last one again', async () => {
    const first = await change(1)
    await change(2); await change(3)
    const h = await listen(first)
    await expect.poll(() => h.text).toContain('"version":3')
    expect(h.text.match(/"version":\d/g)).toEqual(['"version":2', '"version":3'])
    h.leave()
  })
  it('is not opened for somebody who may not read', async () => {
    allowed = false
    expect((await s.call('GET', `/orders/${order}/events`, undefined, { 'x-test-person': 'a' })).json.error?.code).toBe('NOT_FOUND')
  })
  it('ends for somebody who may no longer read', async () => {
    const h = await listen()
    allowed = false
    await expect.poll(() => h.ended, { timeout: 3_000 }).toBe(true)
  })
  it('fits the client that all screens use', async () => {
    slow = 400
    const client = createClient({ base: s.base, headers: () => ({ 'x-test-person': 'c' }), waitMs: 200 }), key = randomUUID(), ask = { path: { id: order }, body: { paymentMethod: 'WHISH' as const }, key }
    // Two taps in the same moment: the second one waits, asks again by itself and gets the answer of the first.
    const [one, two] = await Promise.all([client.post('/orders/{id}/payments', ask), client.post('/orders/{id}/payments', ask)])
    expect(two).toEqual(one)
    expect(runs).toBe(1)
    await expect(client.post('/orders/{id}/payments', { ...ask, body: { paymentMethod: 'CASH_ON_PICKUP' } })).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH', status: 422 })
    const heard: LiveEvent[] = []
    let opened = 0
    const stop = client.listen(`/orders/${order}/events`, { event: (e) => heard.push(e), open: () => opened++ })
    await expect.poll(() => opened).toBe(1)
    const id = await change(4)
    await expect.poll(() => heard).toEqual([{ id, event: 'order.updated', data: { orderId: order, version: 4 } }])
    // The line breaks while something changes: the client comes back and hears it.
    await breakLine()
    await change(5)
    await expect.poll(() => heard.map((e) => e.data['version']), { timeout: 8_000 }).toEqual([4, 5])
    stop()
  })
  it('ends the streams when the line to the database breaks, so that nobody misses something silently', async () => {
    const h = await listen()
    await breakLine()
    await expect.poll(() => h.ended, { timeout: 8_000 }).toBe(true)
    const again = await listen()
    await change(5)
    await expect.poll(() => again.text).toContain('"version":5')
    again.leave()
  })
})

it('stops at once, also while somebody holds an open line and never says anything', async () => {
  const s = await start(url, {}, { JOBS: 'apart' })
  expect((await s.call('GET', '/health/live')).status).toBe(200)
  const line = connect((s.app.getHttpServer().address() as AddressInfo).port, '127.0.0.1'), closed = new Promise((done) => line.once('close', done))
  line.on('error', () => undefined)
  await new Promise((done) => line.once('connect', done))
  const began = Date.now()
  await Promise.all([s.app.close(), closed])
  expect(Date.now() - began).toBeLessThan(5_000)
})
