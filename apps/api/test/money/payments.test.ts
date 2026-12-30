import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PaymentMethod } from '../../src/generated/prisma/enums.ts'
import { newId } from '../../src/ids.ts'
import { makeAccess } from '../../src/modules/auth/secrets.ts'
import { Books } from '../../src/modules/payments/books.ts'
import { decide, nextCheck, refundable } from '../../src/modules/payments/payments.rules.ts'
import { Payments } from '../../src/modules/payments/payments.ts'
import { PretendWhish } from '../../src/modules/payments/provider.ts'
import { restaurant } from '../base/people.ts'
import { order } from './order.ts'

type Started = { paymentId: string; status: string; redirectUrl: string; error?: { code: string } }
type Shown = { id: string; status: string; amountMinor: number }
let r: Awaited<ReturnType<typeof restaurant>>, whish: PretendWhish, payments: Payments, books: Books
beforeAll(async () => {
  whish = new PretendWhish('http://whish.test', await mkdtemp(path.join(tmpdir(), 'whish-')))
  r = await restaurant('money_payments', { provider: whish })
  payments = r.app.get(Payments); books = r.app.get(Books)
  await r.prisma.restaurant.updateMany({ data: { cashCurrency: 'LBP' } })
})
afterAll(() => r.app.close())

const base = () => r.base.replace('/v1', '')
/** The address that the app opens, on the port of this test. */
const visit = (address: string, step = '', method = 'GET') => fetch(base() + new URL(address).pathname + step, { redirect: 'manual', method })
const look = (id: string) => r.prisma.payment.findUniqueOrThrow({ where: { id }, include: { order: true, refunds: true } })
/** A customer with an order that waits for Whish. */
async function buying(method: PaymentMethod = 'WHISH', more: object = {}) {
  const { id: userId } = await r.customer(), session = newId()
  await r.prisma.session.create({ data: { id: session, userId, refreshTokenHash: randomUUID().replaceAll('-', '').repeat(2), expiresAt: new Date(Date.now() + 9e6) } })
  const headers = { authorization: `Bearer ${makeAccess(r.keys, userId, session)}` }, orderId = await order(r, r.A, { userId, status: 'PENDING', paymentMethod: method, ...more })
  const p = await r.db.transaction(() => payments.start({ orderId }, method, 1_650n, 'USD'))
  return { userId, orderId, headers, ...p, redirectUrl: p.redirectUrl ?? '', ask: () => r.ask<Shown>('GET', `/payments/${p.paymentId}`, undefined, headers), retry: (paymentMethod = 'WHISH') => r.ask<Started>('POST', `/orders/${orderId}/payments`, { paymentMethod }, { ...headers, 'idempotency-key': randomUUID() }) }
}
/** Up to the page of Whish. */
async function atWhish(more: object = {}) { const b = await buying('WHISH', more), res = await visit(b.redirectUrl); expect([res.status, res.headers.get('location')]).toEqual([303, `http://whish.test/pretend-whish/${b.paymentId}`]); return b }
const older = (id: string, minutes: number) => r.prisma.payment.update({ where: { id }, data: { createdAt: new Date(Date.now() - minutes * 60_000) } })
const alarms = async (id: string) => (await r.prisma.auditLog.findMany({ where: { entityId: id, action: { startsWith: 'payment.alarm' } } })).map((a) => a.action.slice(14))

describe('the rules', () => {
  const p = { status: 'REQUIRES_ACTION' as const, amountMinor: 1_650n, currency: 'USD', failureCode: null, capturedAt: null, ageMinutes: 1, wanted: true }, paid = { status: 'CAPTURED' as const, amountMinor: 1_650n, currency: 'USD' }
  it('unknown is not failed, and only equal money counts', () => {
    expect(decide(p, paid)).toBe('CAPTURE')
    expect(decide(p, { ...paid, amountMinor: 1_649n })).toBe('MISMATCH')
    expect(decide(p, { ...paid, currency: 'LBP' })).toBe('MISMATCH')
    expect(decide({ ...p, wanted: false }, paid)).toBe('LATE')
    expect(decide({ ...p, ageMinutes: 5_000 }, { status: 'UNKNOWN' })).toBe('STILL_UNKNOWN')
    expect(decide({ ...p, ageMinutes: 5_000, failureCode: 'UNKNOWN' }, { status: 'UNKNOWN' })).toBe('NOTHING')
    expect(decide({ ...p, ageMinutes: 31 }, { status: 'PENDING' })).toBe('EXPIRE')
    expect(decide(p, { status: 'PENDING' })).toBe('NOTHING')
    for (const a of [paid, { status: 'FAILED' as const }]) expect(decide({ ...p, status: 'CAPTURED', capturedAt: new Date() }, a)).toBe('NOTHING')
  })
  it('asks often while somebody waits, then less, then no more', () => expect([nextCheck('REQUIRES_ACTION', 0), nextCheck('REQUIRES_ACTION', 10), nextCheck('REQUIRES_ACTION', 99), nextCheck('FAILED', 99), nextCheck('FAILED', 9_999), nextCheck('CAPTURED', 0)]).toEqual([5, 30, 600, 3_600, undefined, undefined]))
  it('requests that wait count as given back', () => expect(refundable(1_000n, [{ status: 'REQUESTED', amountMinor: 300n }, { status: 'DENIED', amountMinor: 900n }, { status: 'SUCCEEDED', amountMinor: 200n }])).toBe(500n))
})

describe('paying with Whish', () => {
  it('AC-06: is paid only after the server has asked, and the order waits for its answer', async () => {
    const b = await atWhish()
    expect((await b.ask()).json).toMatchObject({ status: 'REQUIRES_ACTION', amountMinor: 1_650 })
    await whish.behave(b.paymentId, { status: 'CAPTURED' })
    const back = await visit(b.redirectUrl, '/back')
    expect([back.status, (await look(b.paymentId)).order?.status]).toEqual([200, 'PENDING'])
    await expect.poll(async () => (await b.ask()).json.status, { timeout: 9_000 }).toBe('CAPTURED')
  })
  it('works also when nobody comes back and no message arrives: the worker asks by itself', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'CAPTURED' })
    await expect.poll(async () => (await look(b.paymentId)).status, { timeout: 15_000, interval: 300 }).toBe('CAPTURED')
  })
  it('AC-08: 10 answers at once capture once and tell it once', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'CAPTURED' })
    await Promise.all([...Array.from({ length: 10 }, () => payments.check(b.paymentId)), ...Array.from({ length: 10 }, () => visit(b.redirectUrl, '/told', 'POST'))])
    expect((await look(b.paymentId)).status).toBe('CAPTURED')
    expect(await r.prisma.outboxEvent.count({ where: { type: 'payment.captured', aggregateId: b.paymentId } })).toBe(1)
    expect(await r.prisma.auditLog.count({ where: { action: 'payment.captured', entityId: b.paymentId } })).toBe(1)
  })
  it('a forged message changes nothing', async () => {
    const b = await atWhish()
    for (const res of [await visit(b.redirectUrl, '/told', 'POST'), await visit(b.redirectUrl, '/told'), await r.ask('GET', '/payments/callback/whish')]) expect(res.status).toBe(204)
    expect((await r.ask('POST', '/payments/webhook/whish', { reference: b.paymentId, status: 'success' })).code).toBe('SIGNATURE_INVALID')
    expect((await visit(`http://x/pay/${'a'.repeat(80)}/told`)).status).toBe(404)
    expect((await look(b.paymentId)).status).toBe('REQUIRES_ACTION')
  })
  it('AC-07: a refused payment keeps the order for another try', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'FAILED' }); await payments.check(b.paymentId)
    expect(await look(b.paymentId)).toMatchObject({ status: 'FAILED', order: { status: 'PAYMENT_FAILED' } })
    const again = (await b.retry()).json
    expect(again.paymentId).not.toBe(b.paymentId)
    expect((await b.retry()).code).toBe('ORDER_STATE_INVALID')
    await visit(again.redirectUrl); await whish.behave(again.paymentId, { status: 'CAPTURED' }); await payments.check(again.paymentId)
    expect(await look(again.paymentId)).toMatchObject({ status: 'CAPTURED', order: { status: 'PENDING' } })
    expect((await b.retry()).code).toBe('ALREADY_PAID')
    expect((await r.prisma.orderStatusHistory.findMany({ where: { orderId: b.orderId }, orderBy: { createdAt: 'asc' } })).map((h) => `${h.toStatus} ${h.actorType}`)).toEqual(['PAYMENT_FAILED SYSTEM', 'PENDING CUSTOMER'])
  })
  it('can become cash after it failed, but only the kind that fits, and not above the limit', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'FAILED' }); await payments.check(b.paymentId)
    expect((await b.retry('CASH_ON_DELIVERY')).code).toBe('VALIDATION_FAILED')
    expect((await b.retry('ONLINE_CARD')).code).toBe('VALIDATION_FAILED')
    expect((await b.retry('WHISH_QR')).code).toBe('VALIDATION_FAILED')
    expect((await b.retry('CASH_ON_PICKUP')).json).toMatchObject({ status: 'PENDING' })
    expect((await look(b.paymentId)).order).toMatchObject({ status: 'PENDING', paymentMethod: 'CASH_ON_PICKUP' })
  })
  it('the wrong amount or currency stops, and somebody is told once', async () => {
    for (const how of [{ amountMinor: '1649' }, { currency: 'LBP' }]) {
      const b = await atWhish()
      await whish.behave(b.paymentId, { status: 'CAPTURED', ...how }); await payments.check(b.paymentId); await payments.check(b.paymentId)
      expect(await look(b.paymentId)).toMatchObject({ status: 'REQUIRES_ACTION', capturedAt: null, nextCheckAt: null, order: { status: 'PENDING' } })
      expect(await alarms(b.paymentId)).toEqual(['amount'])
    }
  })
  it('no answer is not "failed": it keeps asking, and tells the staff after half an hour', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'BROKEN' }); await payments.check(b.paymentId)
    expect(await look(b.paymentId)).toMatchObject({ status: 'REQUIRES_ACTION', order: { status: 'PENDING' } })
    await older(b.paymentId, 31); await payments.check(b.paymentId); await payments.check(b.paymentId)
    expect((await look(b.paymentId)).nextCheckAt).not.toBeNull()
    expect(await alarms(b.paymentId)).toEqual(['unknown'])
    await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId)
    expect((await look(b.paymentId)).status).toBe('CAPTURED')
  })
  it('a link that nobody finished ends after 30 minutes, opened or not', async () => {
    const [seen, never] = [await atWhish(), await buying()]
    for (const b of [seen, never]) { await older(b.paymentId, 31); await payments.check(b.paymentId) }
    expect(await look(seen.paymentId)).toMatchObject({ status: 'CANCELLED', failureCode: 'EXPIRED', order: { status: 'PAYMENT_FAILED' } })
    await payments.check(never.paymentId)
    expect(await look(never.paymentId)).toMatchObject({ status: 'CANCELLED', nextCheckAt: null })
    expect((await visit(never.redirectUrl)).status).toBe(409)
  })
  it('money for a cancelled order goes back by itself', async () => {
    const b = await atWhish()
    await r.prisma.order.update({ where: { id: b.orderId }, data: { status: 'CANCELLED' } })
    await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId)
    expect(await alarms(b.paymentId)).toEqual(['late'])
    await expect.poll(async () => { const p = await look(b.paymentId); return [p.status, p.refundedMinor, p.order?.status, p.refunds.map((x) => x.status)] }, { timeout: 9_000, interval: 200 }).toEqual(['REFUNDED', 1_650n, 'REFUNDED', ['SUCCEEDED']])
    expect(Object.values((await whish.read(b.paymentId))?.refunds ?? {})).toEqual(['1650'])
  })
  it('paid twice: the second money goes back and the order stays paid', async () => {
    const b = await atWhish()
    await older(b.paymentId, 31); await payments.check(b.paymentId)
    const again = (await b.retry()).json
    await visit(again.redirectUrl); await whish.behave(again.paymentId, { status: 'CAPTURED' }); await payments.check(again.paymentId)
    await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId)
    await expect.poll(async () => { const p = await look(b.paymentId); return [p.status, p.failureCode, p.refundedMinor] }, { timeout: 9_000, interval: 200 }).toEqual(['CANCELLED', 'LATE_MONEY', 1_650n])
    expect(await look(again.paymentId)).toMatchObject({ status: 'CAPTURED', refundedMinor: 0n, order: { status: 'PENDING' } })
  })
  it('a refused payment that worked after all pays the order, and the second link closes', async () => {
    const b = await atWhish()
    await whish.behave(b.paymentId, { status: 'FAILED' }); await payments.check(b.paymentId)
    const again = (await b.retry()).json
    await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId)
    expect(await look(b.paymentId)).toMatchObject({ status: 'CAPTURED', order: { status: 'PENDING' } })
    expect((await visit(again.redirectUrl)).status).toBe(409)
  })
  it('cash while the page of Whish is still loading: nobody is sent there to pay again', async () => {
    const b = await buying(), c = await staff('cashier', '0'), create = whish.createPayment.bind(whish)
    let answer = () => { /* set below */ }, called = () => { /* set below */ }
    const answers = new Promise<void>((done) => { answer = done }), asked = new Promise<void>((done) => { called = done })
    whish.createPayment = async (p) => { called(); await answers; return create(p) }
    try {
      const page = visit(b.redirectUrl)
      await asked
      expect((await c.post('/payments/cash', { orderId: b.orderId, tendered: [{ currency: 'USD', amountMinor: 1_650 }] })).status).toBe(200)
      answer()
      expect((await page).status).toBe(409)
    } finally { answer(); whish.createPayment = create }
  })
  it('an order typed by staff is confirmed as soon as it is paid', async () => {
    const b = await atWhish({ takenByUserId: (await r.staff('waiter', r.A)).id })
    await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId)
    expect((await look(b.paymentId)).order?.status).toBe('CONFIRMED')
  })
  it('the page of Whish is asked once, however often the guest taps', async () => {
    const b = await buying(), all = await Promise.all(Array.from({ length: 6 }, () => visit(b.redirectUrl)))
    expect(new Set(all.map((x) => x.headers.get('location')))).toEqual(new Set([`http://whish.test/pretend-whish/${b.paymentId}`]))
  })
  it('the pretended page works like a page of Whish, on a developer\'s computer', async () => {
    const b = await atWhish(), here = `${base()}/pretend-whish/${b.paymentId}`, seen = await fetch(here)
    expect([seen.status, await seen.text()]).toEqual([200, expect.stringContaining('No real money moves here')])
    const paid = await fetch(`${here}?do=pay`, { method: 'POST', redirect: 'manual' })
    expect([paid.status, new URL(paid.headers.get('location') ?? '').pathname]).toEqual([303, `${new URL(b.redirectUrl).pathname}/back`])
    await payments.check(b.paymentId)
    expect((await look(b.paymentId)).status).toBe('CAPTURED')
  })
  it('the jobs also start as a program of their own', async () => {
    const p = spawn(process.execPath, ['src/worker.ts'], { cwd: path.resolve(import.meta.dirname, '../..'), env: { ...process.env, NODE_ENV: 'development', DATABASE_URL: r.url } })
    let said = ''
    p.stdout.on('data', (x) => { said += String(x) }); p.stderr.on('data', (x) => { said += String(x) })
    try { await expect.poll(() => said, { timeout: 40_000 }).toContain('Worker: waiting for jobs') } finally { p.kill() }
    expect(said).not.toContain('error')
  })
  it('belongs to its customer', async () => {
    const [b, other] = [await atWhish(), await buying()]
    expect((await r.ask('GET', `/payments/${b.paymentId}`, undefined, other.headers)).code).toBe('NOT_FOUND')
    expect((await r.ask('POST', `/orders/${b.orderId}/payments`, { paymentMethod: 'WHISH' }, { ...other.headers, 'idempotency-key': randomUUID() })).code).toBe('NOT_FOUND')
  })
})

/** Somebody of the staff with an open drawer, if wanted. */
async function staff(key: string, float?: string, branchId = r.A) {
  const { id } = await r.staff(key, branchId), headers = await r.cookie(id), post = <T = Record<string, unknown>>(p: string, body?: unknown) => r.ask<T & { error?: { code: string } }>('POST', `/staff${p}`, body, { ...headers, 'idempotency-key': randomUUID() })
  if (float !== undefined) await post('/cash-shifts', { branchId, openingFloat: { USD: float, LBP: '0' } })
  return { id, headers, post, drawer: () => r.prisma.cashShift.findFirstOrThrow({ where: { cashierUserId: id }, orderBy: { openedAt: 'desc' } }) }
}
const rate = async (hoursAgo: number) => { const { id } = await r.staff('manager'); await r.prisma.exchangeRate.create({ data: { id: newId(), fromCurrency: 'USD', toCurrency: 'LBP', rate: '89500', setByUserId: id, effectiveFrom: new Date(Date.now() - hoursAgo * 3_600_000) } }) }

describe('cash', () => {
  type Taken = { payment: Shown; change: { currency: string; amountMinor: number }[] }
  const usd = (amountMinor: number) => [{ currency: 'USD', amountMinor }]
  it('needs the rate of today as soon as pounds move', async () => {
    await rate(48)
    const c = await staff('cashier', '0'), orderId = await order(r, r.A)
    expect((await r.ask('GET', '/staff/cash-shifts/current', undefined, await r.cookie((await r.staff('cashier', r.A)).id))).json).toEqual({ drawer: null })
    expect((await c.post('/payments/cash', { orderId, tendered: usd(2_000) })).details).toEqual({ fields: [{ field: 'tendered', rule: 'rateOfToday' }] })
    await rate(0)
    const t = await c.post<Taken>('/payments/cash', { orderId, tendered: usd(2_000) })
    // 3.50 back: 3 dollars and half a dollar in pounds, 44,750 to the nearest thousand.
    expect(t.json).toMatchObject({ payment: { status: 'CAPTURED', amountMinor: 1_650 }, change: [{ currency: 'USD', amountMinor: 300 }, { currency: 'LBP', amountMinor: 45_000 }] })
    expect((await c.post('/cash-shifts/current/close', { countedCash: { USD: '1700', LBP: '0' } })).json['expectedCash']).toEqual({ USD: '1700', LBP: '-45000' })
  })
  it('two currencies together, too little, wrong currency, no drawer, twice', async () => {
    const c = await staff('cashier', '0'), orderId = await order(r, r.A), pay = (body: object) => c.post<Taken>('/payments/cash', { orderId, ...body })
    expect((await pay({ tendered: usd(1_600) })).details).toEqual({ missingMinor: 50 })
    expect((await pay({ tendered: [{ currency: 'EUR', amountMinor: 9_000 }] })).code).toBe('VALIDATION_FAILED')
    const mixed = await pay({ tendered: [...usd(1_000), { currency: 'LBP', amountMinor: 600_000 }], changeCurrency: 'LBP' })
    expect(mixed.json.change).toEqual([{ currency: 'LBP', amountMinor: 18_000 }])
    expect((await pay({ tendered: usd(1_650) })).code).toBe('ALREADY_PAID')
    expect((await (await staff('cashier')).post('/payments/cash', { orderId: await order(r, r.A), tendered: usd(1_650) })).code).toBe('NO_OPEN_SHIFT')
    expect((await c.post('/payments/cash', { orderId: await order(r, r.B), tendered: usd(1_650) })).code).toBe('NOT_FOUND')
    expect((await c.post('/payments/cash', { orderId: await order(r, r.A, { status: 'CANCELLED' }), tendered: usd(1_650) })).code).toBe('ORDER_STATE_INVALID')
  })
  it('is refused while the guest is paying on the phone', async () => {
    const b = await atWhish(), c = await staff('cashier', '0')
    expect((await c.post('/payments/cash', { orderId: b.orderId, tendered: usd(1_650) })).code).toBe('SHARE_LOCKED')
  })
  it('eight cashiers at once take it once', async () => {
    const orderId = await order(r, r.A), all = await Promise.all((await Promise.all(Array.from({ length: 8 }, () => staff('cashier', '0')))).map((c) => c.post('/payments/cash', { orderId, tendered: usd(1_650) })))
    expect(all.map((x) => x.code ?? x.status).sort()).toEqual([200, ...Array.from({ length: 7 }, () => 'ALREADY_PAID')])
  })
  it('our own QR code is confirmed by a person, once', async () => {
    await r.prisma.setting.update({ where: { key: 'payments.whishQrText' }, data: { value: 'pay-me' } })
    const b = await buying('WHISH_QR'), c = await staff('cashier')
    expect(b).toMatchObject({ qrText: 'pay-me', status: 'PENDING' })
    expect((await c.post<Shown>(`/payments/${b.paymentId}/confirm`)).json.status).toBe('CAPTURED')
    expect((await c.post(`/payments/${b.paymentId}/confirm`)).code).toBe('ALREADY_PAID')
    expect((await look(b.paymentId)).collectedByUserId).toBe(c.id)
    expect((await c.post(`/payments/${(await atWhish()).paymentId}/confirm`)).code).toBe('ORDER_STATE_INVALID')
  })
  it('somebody who wanted to pay cash pays with our QR code at the till: one payment, no drawer', async () => {
    const c = await staff('cashier'), qr = (body: object, who = c) => who.post<Shown>('/payments/qr', body), waits = await buying('CASH_ON_PICKUP'), text = { where: { key: 'payments.whishQrText' } }
    await r.prisma.setting.update({ ...text, data: { value: '' } })
    expect((await qr({ orderId: waits.orderId })).details).toEqual({ fields: [{ field: 'paymentMethod', rule: 'off' }] })
    await r.prisma.setting.update({ ...text, data: { value: 'pay-me' } })
    const done = await qr({ orderId: waits.orderId }), rows = await r.prisma.payment.findMany({ where: { orderId: waits.orderId } })
    expect([done.status, done.json], JSON.stringify(done.json)).toEqual([200, expect.objectContaining({ id: waits.paymentId, status: 'CAPTURED', method: 'WHISH_QR', amountMinor: 1_650 })])
    expect(rows.map((p) => [p.provider, p.collectedByUserId, p.cashShiftId, p.tendered])).toEqual([['whish-qr', c.id, null, null]])
    expect((await r.prisma.order.findUniqueOrThrow({ where: { id: waits.orderId } })).paymentMethod).toBe('WHISH_QR')
    expect((await qr({ orderId: waits.orderId })).code).toBe('ALREADY_PAID')
    // The guest chose the code already: that payment is the one.
    const chosen = await buying('WHISH_QR')
    expect((await qr({ orderId: chosen.orderId })).json.id).toBe(chosen.paymentId)
    expect((await qr({ orderId: (await atWhish()).orderId })).code).toBe('SHARE_LOCKED')
    expect((await qr({ orderId: await order(r, r.A, { status: 'CANCELLED' }) })).code).toBe('ORDER_STATE_INVALID')
    expect([(await qr({ orderId: await order(r, r.B) })).code, (await qr({ orderId: await order(r, r.A) }, await staff('chef'))).code, (await qr({})).code]).toEqual(['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_FAILED'])
  })
  it('cash and our QR code at the same moment: one of them', async () => {
    const orderId = await order(r, r.A), c = await staff('cashier', '0'), all = await Promise.all([1, 2, 3].flatMap(() => [c.post('/payments/qr', { orderId }), c.post('/payments/cash', { orderId, tendered: usd(1_650) })]))
    expect(all.map((x) => x.code ?? x.status).sort()).toEqual([200, ...Array.from({ length: 5 }, () => 'ALREADY_PAID')])
  })
  it('the text of the code goes to who takes the money, not to the kitchen', async () => {
    const text = async (key: string) => (await r.ask<{ items: { whishQrText: string | null }[] }>('GET', '/staff/branches', undefined, (await staff(key)).headers)).json.items.map((b) => b.whishQrText)
    expect([await text('cashier'), await text('waiter'), await text('chef')]).toEqual([['pay-me'], ['pay-me'], [null]])
  })
})

describe('a wrong amount from Whish', () => {
  type Listed = { items: { id: string; toSendBack: { amountMinor: number; currency: string } | null }[] }
  const usd = [{ currency: 'USD', amountMinor: 1_650 }], arrived = async (more: object = { amountMinor: '1600' }, about: object = {}) => { const b = await atWhish(about); await whish.behave(b.paymentId, { status: 'CAPTURED', ...more }); await payments.check(b.paymentId); return b }
  const back = (who: Awaited<ReturnType<typeof staff>>, id: string, amountMinor = 1_600, currency = 'USD') => who.post<Shown>(`/payments/${id}/sent-back`, { amountMinor, currency, reason: 'Whish transfer 1042' })
  it('is written down, listed, and nobody can pay a second time until it is back', async () => {
    const b = await arrived(), c = await staff('cashier', '0'), m = await staff('manager')
    expect((await r.prisma.auditLog.findFirstOrThrow({ where: { entityId: b.paymentId, action: 'payment.alarm.amount' } })).changes).toEqual({ amountMinor: '1600', currency: 'USD' })
    const list = async () => (await r.ask<Listed>('GET', `/staff/payments?branchId=${r.A}&toSendBack=true&limit=50`, undefined, m.headers)).json.items.find((p) => p.id === b.paymentId)?.toSendBack
    expect(await list()).toEqual({ amountMinor: 1_600, currency: 'USD' })
    expect([(await c.post('/payments/cash', { orderId: b.orderId, tendered: usd })).code, (await b.retry()).code, (await visit(b.redirectUrl)).status, (await m.post(`/orders/${b.orderId}/adjustments`, { type: 'DISCOUNT', amountMinor: 50, reason: 'x' })).code]).toEqual(['WRONG_AMOUNT', 'WRONG_AMOUNT', 409, 'WRONG_AMOUNT'])
    // Only the sum that arrived, and only by somebody who may give money back.
    expect([(await back(m, b.paymentId, 1_650)).details, (await back(m, b.paymentId, 1_600, 'LBP')).code, (await back(c, b.paymentId)).code]).toEqual([{ fields: [{ field: 'amountMinor', rule: 'received' }] }, 'VALIDATION_FAILED', 'FORBIDDEN'])
    const all = await Promise.all([m, await staff('manager')].map((who) => back(who, b.paymentId)))
    expect(all.map((x) => x.code ?? x.json.status).sort()).toEqual(['FAILED', 'ORDER_STATE_INVALID'])
    expect((await r.prisma.auditLog.findMany({ where: { entityId: b.paymentId, action: 'payment.sent-back' } })).map((a) => a.changes)).toEqual([{ amountMinor: 1_600, currency: 'USD', reason: 'Whish transfer 1042' }])
    // Whish still says the same about it. That is over.
    await payments.check(b.paymentId)
    expect([await alarms(b.paymentId), await list(), await look(b.paymentId)]).toEqual([['amount'], undefined, expect.objectContaining({ failureCode: 'AMOUNT_RETURNED', nextCheckAt: null, order: expect.objectContaining({ status: 'PAYMENT_FAILED' }) })])
    expect((await c.post<{ payment: Shown }>('/payments/cash', { orderId: b.orderId, tendered: usd })).json.payment.status).toBe('CAPTURED')
  })
  it('the same request twice counts once', async () => {
    const b = await arrived({ currency: 'LBP' }), m = await staff('manager'), headers = { ...m.headers, 'idempotency-key': randomUUID() }, go = () => r.ask<Shown>('POST', `/staff/payments/${b.paymentId}/sent-back`, { amountMinor: 1_650, currency: 'LBP', reason: 'Sent back' }, headers)
    expect([(await go()).json.status, (await go()).json.status]).toEqual(['FAILED', 'FAILED'])
    expect(await r.prisma.auditLog.count({ where: { entityId: b.paymentId, action: 'payment.sent-back' } })).toBe(1)
  })
  it('not for a payment that is paid, still waits, or gives no answer', async () => {
    const [paid, waits, silent] = [await atWhish(), await atWhish(), await atWhish()], m = await staff('manager')
    await whish.behave(paid.paymentId, { status: 'CAPTURED' }); await payments.check(paid.paymentId)
    await whish.behave(silent.paymentId, { status: 'BROKEN' }); await older(silent.paymentId, 31); await payments.check(silent.paymentId)
    for (const b of [paid, waits, silent]) expect((await back(m, b.paymentId, 1_650)).code).toBe('ORDER_STATE_INVALID')
  })
  it('when the order is cancelled it never goes back by itself, but the staff hears of it once more', async () => {
    const b = await arrived({}, { takenByUserId: null }), wrong = await arrived(), m = await staff('manager')
    for (const x of [b, wrong]) expect((await m.post(`/orders/${x.orderId}/cancel`, { reason: 'Gone home' })).status).toBe(200)
    expect([(await alarms(wrong.paymentId)).sort(), (await look(wrong.paymentId)).refunds, (await look(b.paymentId)).refunds.length]).toEqual([['amount', 'by-hand'], [], 1])
    expect((await back(m, wrong.paymentId)).json.status).toBe('FAILED')
    expect(await look(wrong.paymentId)).toMatchObject({ order: { status: 'CANCELLED' }, refundedMinor: 0n })
  })
})
describe('refunds need two people', () => {
  type Back = { id: string; status: string; amountMinor: number }
  const byWhish = async () => { const b = await atWhish(); await whish.behave(b.paymentId, { status: 'CAPTURED' }); await payments.check(b.paymentId); return b.paymentId }
  const byCash = async (c: Awaited<ReturnType<typeof staff>>) => (await c.post<{ payment: Shown }>('/payments/cash', { orderId: await order(r, r.A, { status: 'DELIVERED' }), tendered: [{ currency: 'USD', amountMinor: 1_650 }] })).json.payment.id
  const ask = async (who: Awaited<ReturnType<typeof staff>>, paymentId: string, amountMinor: number) => (await who.post<Back>(`/payments/${paymentId}/refunds`, { amountMinor, reason: 'Cold pizza' }))
  it('AC: who asked cannot say yes; somebody else can, once; the worker brings it to Whish once', async () => {
    const [m, other] = [await staff('manager'), await staff('manager')], id = await byWhish(), a = await ask(m, id, 1_000)
    expect([a.status, a.json.status]).toEqual([201, 'REQUESTED'])
    expect((await m.post(`/refunds/${a.json.id}/approve`)).code).toBe('SAME_PERSON')
    const yes = await Promise.all([1, 2, 3].map(() => other.post(`/refunds/${a.json.id}/approve`)))
    expect(yes.map((x) => x.code ?? x.status).sort()).toEqual([200, 'ORDER_STATE_INVALID', 'ORDER_STATE_INVALID'])
    await expect.poll(async () => { const p = await look(id); return [p.status, p.refundedMinor] }, { timeout: 9_000, interval: 200 }).toEqual(['PARTIALLY_REFUNDED', 1_000n])
    expect(Object.values((await whish.read(id))?.refunds ?? {})).toEqual(['1000'])
  })
  it('never gives back more than was paid, also with requests at the same moment', async () => {
    const m = await staff('manager'), id = await byWhish(), all = await Promise.all(Array.from({ length: 4 }, () => ask(m, id, 700)))
    expect(all.map((x) => x.code ?? x.status).sort()).toEqual([201, 201, 'REFUND_TOO_LARGE', 'REFUND_TOO_LARGE'])
    const no = await (await staff('manager')).post<Back>(`/refunds/${all.find((x) => x.status === 201)?.json.id}/deny`, { reason: 'Eaten' })
    expect(no.json.status).toBe('DENIED')
    expect((await ask(m, id, 950)).status).toBe(201)
  })
  it('the list says what it was for, who took it, and what can still be given back', async () => {
    const c = await staff('cashier', '0'), m = await staff('manager'), id = await byCash(c), waits = (await buying()).paymentId
    await ask(m, id, 500)
    const { items } = (await r.ask<{ items: { id: string }[] }>('GET', `/staff/payments?branchId=${r.A}&limit=50`, undefined, m.headers)).json, find = (x: string) => items.find((p) => p.id === x)
    expect(find(id)).toMatchObject({ status: 'CAPTURED', amountMinor: 1_650, tipMinor: 0, refundedMinor: 0, refundableMinor: 1_150, branchId: r.A, label: expect.stringMatching(/^#\d+$/), tendered: { USD: '1650' }, takenBy: { id: c.id } })
    // Nothing came in yet, so there is nothing to give back.
    expect(find(waits)).toMatchObject({ refundableMinor: 0, capturedAt: null, takenBy: null, tendered: null })
  })
  it('cash leaves the drawer of who asked, else of who agrees, else nothing happens', async () => {
    const c = await staff('cashier', '9000'), [asks, agrees] = [await staff('manager'), await staff('manager')], id = await byCash(c), one = (await ask(asks, id, 725)).json.id
    expect((await agrees.post(`/refunds/${one}/approve`)).code).toBe('NO_OPEN_SHIFT')
    expect((await r.prisma.refund.findUniqueOrThrow({ where: { id: one } })).status).toBe('REQUESTED')
    await agrees.post('/cash-shifts', { branchId: r.A, openingFloat: { USD: '5000', LBP: '100000' } })
    expect((await agrees.post<Back>(`/refunds/${one}/approve`)).json.status).toBe('SUCCEEDED')
    // 7.25 dollars: 7 dollars and 22,375 pounds, to the nearest thousand.
    expect(await r.prisma.refund.findUniqueOrThrow({ where: { id: one } })).toMatchObject({ cashShiftId: (await agrees.drawer()).id, cashGiven: { USD: '700', LBP: '22000' } })
    expect((await agrees.post('/cash-shifts/current/close', { countedCash: { USD: '4300', LBP: '78000' } })).json['expectedCash']).toEqual({ USD: '4300', LBP: '78000' })
  })
  it('the whole amount of a delivered order makes it a refunded one', async () => {
    const [m, other] = [await staff('manager', '9000'), await staff('manager')], id = await byCash(await staff('cashier', '0'))
    await other.post(`/refunds/${(await ask(m, id, 1_650)).json.id}/approve`)
    expect(await look(id)).toMatchObject({ status: 'REFUNDED', order: { status: 'REFUNDED' } })
  })
  it('a cancelled order gives cash back from the drawer that took it, or tells the manager when that one is counted', async () => {
    const c = await staff('cashier', '0'), first = await byCash(c), second = await byCash(c)
    await r.db.transaction(() => books.giveBack(first, 'Cancelled'))
    expect(await look(first)).toMatchObject({ status: 'REFUNDED', refunds: [{ status: 'SUCCEEDED', cashShiftId: (await c.drawer()).id }] })
    // Two times 16.50 came in. 16 dollars went out again, and the half dollar in pounds, of which there were none.
    expect((await c.post('/cash-shifts/current/close', { countedCash: { USD: '1700', LBP: '0' } })).json).toMatchObject({ expectedCash: { USD: '1700', LBP: '-45000' } })
    await r.db.transaction(() => books.giveBack(second, 'Cancelled')); await r.db.transaction(() => books.giveBack(second, 'Cancelled'))
    expect(await look(second)).toMatchObject({ status: 'CAPTURED', refunds: [{ status: 'PROCESSING', cashShiftId: null }] })
    expect(await alarms(second)).toEqual(['by-hand'])
    const m = await staff('manager'), [waiting] = (await look(second)).refunds
    expect((await m.post<Back>(`/refunds/${waiting?.id}/done`, { reference: 'cash' })).json.status).toBe('SUCCEEDED')
    expect((await look(second)).status).toBe('REFUNDED')
  })
  it('an order that is cancelled gives everything back, also what waited for a second person', async () => {
    const c = await staff('cashier', '0'), m = await staff('manager'), id = await byCash(c), waits = (await ask(m, id, 400)).json.id
    await r.db.transaction(() => books.giveBack(id, 'Cancelled'))
    expect(await look(id)).toMatchObject({ status: 'REFUNDED', refundedMinor: 1_650n })
    expect((await (await staff('manager')).post(`/refunds/${waits}/deny`, { reason: 'No' })).code).toBe('ORDER_STATE_INVALID')
  })
  it('one transfer stands for one refund, also when two are written down at the same moment', async () => {
    const [m, other] = [await staff('manager'), await staff('manager')], waiting = await Promise.all([1, 2].map(async () => {
      const id = await byWhish(); await whish.behave(id, { refund: 'NOT_SUPPORTED' })
      const rid = (await ask(m, id, 500)).json.id; await other.post(`/refunds/${rid}/approve`)
      await expect.poll(() => alarms(id), { timeout: 9_000, interval: 200 }).toEqual(['by-hand'])
      return rid
    }))
    const all = await Promise.all(waiting.map((rid) => other.post(`/refunds/${rid}/done`, { reference: 'TR-same' })))
    expect(all.map((x) => x.code ?? x.status).sort()).toEqual([200, 'VALIDATION_FAILED'])
  })
  it('Whish cannot, does not answer, or says no', async () => {
    const [m, other] = [await staff('manager'), await staff('manager')], end = async (refund: 'NOT_SUPPORTED' | 'BROKEN' | 'FAILED') => {
      const id = await byWhish(); await whish.behave(id, { refund })
      const rid = (await ask(m, id, 500)).json.id; await other.post(`/refunds/${rid}/approve`)
      return { id, now: () => r.prisma.refund.findUniqueOrThrow({ where: { id: rid } }) }
    }
    const hand = await end('NOT_SUPPORTED'), away = await end('BROKEN'), no = await end('FAILED')
    await expect.poll(() => alarms(hand.id), { timeout: 9_000, interval: 200 }).toEqual(['by-hand'])
    expect((await hand.now()).status).toBe('PROCESSING')
    // Somebody sends it back by hand, once, and one transfer cannot stand for two refunds.
    const { id: rid } = await hand.now(), listed = (await r.ask<{ items: { id: string }[] }>('GET', '/staff/refunds?status=PROCESSING&limit=50', undefined, m.headers)).json.items.find((x) => x.id === rid)
    expect(listed).toMatchObject({ byHand: true, method: 'WHISH', requestedBy: { id: m.id }, decidedBy: { id: other.id }, label: expect.stringMatching(/^#\d+$/), reference: null })
    expect((await other.post<Back>(`/refunds/${rid}/done`, { reference: 'TR-1' })).json.status).toBe('SUCCEEDED')
    expect((await other.post(`/refunds/${rid}/done`, { reference: 'TR-2' })).code).toBe('ORDER_STATE_INVALID')
    expect(await look(hand.id)).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedMinor: 500n, refunds: [{ providerReference: 'TR-1' }] })
    await expect.poll(async () => (await no.now()).status, { timeout: 9_000, interval: 200 }).toBe('FAILED')
    expect([(await away.now()).status, await alarms(no.id)]).toEqual(['PROCESSING', ['refund-failed']])
    await whish.behave(away.id, { refund: 'SUCCEEDED' }); await r.prisma.refund.updateMany({ where: { paymentId: away.id }, data: { nextCheckAt: new Date() } })
    await expect.poll(async () => (await away.now()).status, { timeout: 9_000, interval: 200 }).toBe('SUCCEEDED')
  })
  it('stay in their branch, and need the permission', async () => {
    const id = await byWhish(), far = await staff('manager', undefined, r.B), c = await staff('cashier'), a = (await ask(await staff('manager'), id, 100)).json
    expect((await ask(far, id, 100)).code).toBe('NOT_FOUND')
    expect((await far.post(`/refunds/${a.id}/approve`)).code).toBe('NOT_FOUND')
    expect((await c.post(`/refunds/${a.id}/approve`)).code).toBe('FORBIDDEN')
    const list = await r.ask<{ items: Shown[] }>('GET', '/staff/payments?limit=50', undefined, far.headers)
    expect(list.json.items).toEqual([])
    expect((await r.ask<{ items: Shown[] }>('GET', '/staff/refunds', undefined, far.headers)).json.items).toEqual([])
    expect((await r.ask('GET', `/staff/refunds?branchId=${r.A}`, undefined, far.headers)).code).toBe('NOT_FOUND')
  })
})

describe('the receipt of the guest', () => {
  type Paid = Shown & { tipMinor: number; refundedMinor: number }
  const receipt = async (b: Awaited<ReturnType<typeof buying>>) => (await r.ask<{ payments: Paid[] }>('GET', `/orders/${b.orderId}/receipt`, undefined, b.headers)).json
  const sums = async (b: Awaited<ReturnType<typeof buying>>) => (await receipt(b)).payments.map((p) => [p.status, p.amountMinor, p.tipMinor, p.refundedMinor])
  it('says how much of it was the tip and how much went back, not before it did, and never who or why', async () => {
    const b = await atWhish({ subtotalMinor: 1_500n, tipMinor: 150n }), [m, other] = [await staff('manager'), await staff('manager')]
    await whish.behave(b.paymentId, { status: 'CAPTURED', refund: 'NOT_SUPPORTED' }); await payments.check(b.paymentId)
    expect(await sums(b)).toEqual([['CAPTURED', 1_650, 150, 0]])
    const { id } = (await m.post<{ id: string }>(`/payments/${b.paymentId}/refunds`, { amountMinor: 500, reason: 'A hair in it' })).json
    expect(await sums(b)).toEqual([['CAPTURED', 1_650, 150, 0]])
    await other.post(`/refunds/${id}/approve`)
    await expect.poll(() => alarms(b.paymentId), { timeout: 9_000, interval: 200 }).toEqual(['by-hand'])
    // Whish cannot do it. It counts when somebody has sent it.
    expect(await sums(b)).toEqual([['CAPTURED', 1_650, 150, 0]])
    await other.post(`/refunds/${id}/done`, { reference: 'TR-77' })
    expect(await sums(b)).toEqual([['PARTIALLY_REFUNDED', 1_650, 150, 500]])
    expect((await b.ask()).json).toEqual((await receipt(b)).payments[0])
    expect(JSON.stringify(await receipt(b))).not.toMatch(/hair|TR-77|requestedBy/)
  })
  it('a wrong amount that was sent back was never a payment, so nothing was refunded', async () => {
    const b = await atWhish(), m = await staff('manager')
    await whish.behave(b.paymentId, { status: 'CAPTURED', amountMinor: '1600' }); await payments.check(b.paymentId)
    expect((await m.post<Paid>(`/payments/${b.paymentId}/sent-back`, { amountMinor: 1_600, currency: 'USD', reason: 'Whish transfer 1042' })).json).toMatchObject({ status: 'FAILED', refundedMinor: 0 })
    expect(await sums(b)).toEqual([['FAILED', 1_650, 0, 0]])
  })
})

describe('what the guest reads in the app', () => {
  type Message = { type: string; title: string; body: string; orderId: string | null }
  /** Everything that happened has been worked off, so what is missing now never comes. */
  const quiet = () => expect.poll(() => r.prisma.outboxEvent.count({ where: { publishedAt: null, failedAt: null } }), { timeout: 9_000, interval: 100 }).toBe(0)
  const inbox = async (b: Awaited<ReturnType<typeof buying>>) => { await quiet(); return (await r.ask<{ items: Message[] }>('GET', '/me/notifications', undefined, b.headers)).json.items.reverse() }
  const answer = async (b: Awaited<ReturnType<typeof buying>>, a: Parameters<typeof whish.behave>[1]) => { await whish.behave(b.paymentId, a); await payments.check(b.paymentId) }
  const said = (type: string, body: string, b: { orderId: string }) => ({ type, orderId: b.orderId, body: expect.stringContaining(body) as string })

  it('"not charged" only when Whish said so', async () => {
    const [no, late] = [await atWhish(), await atWhish()]
    await answer(no, { status: 'FAILED' }); await older(late.paymentId, 31); await payments.check(late.paymentId)
    expect(await inbox(no)).toMatchObject([said('payment.failed', 'You were not charged', no)])
    const other = await inbox(late)
    expect(other).toMatchObject([said('payment.failed', 'to pay', late)])
    expect(other[0]?.body).not.toContain('charged')
  })
  it('no answer from Whish: please do not pay again, once', async () => {
    const b = await atWhish()
    await answer(b, { status: 'BROKEN' }); expect(await inbox(b)).toEqual([])
    await older(b.paymentId, 31); await payments.check(b.paymentId); await payments.check(b.paymentId)
    expect(await inbox(b)).toMatchObject([said('payment.checking', 'do not pay again', b)])
  })
  it('the wrong amount is only for the staff', async () => {
    const b = await atWhish()
    await answer(b, { status: 'CAPTURED', amountMinor: '1' })
    expect([await alarms(b.paymentId), await inbox(b)]).toEqual([['amount'], []])
  })
  it('money that went back, with how much and how, and never before it did', async () => {
    const b = await atWhish(), [m, other] = [await staff('manager', '9000'), await staff('manager')]
    await r.prisma.user.update({ where: { id: b.userId }, data: { locale: 'ar' } })
    await answer(b, { status: 'CAPTURED' }); await whish.behave(b.paymentId, { refund: 'NOT_SUPPORTED' })
    const { id } = (await m.post<{ id: string }>(`/payments/${b.paymentId}/refunds`, { amountMinor: 505, reason: 'Cold pizza' })).json
    await other.post(`/refunds/${id}/approve`)
    await expect.poll(() => alarms(b.paymentId), { timeout: 9_000, interval: 200 }).toEqual(['by-hand'])
    expect(await inbox(b)).toEqual([])
    await other.post(`/refunds/${id}/done`, { reference: 'TR-9' })
    expect(await inbox(b)).toMatchObject([said('refund.done', '\u2066$5.05\u2069 عبر ويش', b)])

    const c = await buying('CASH_ON_PICKUP', { status: 'DELIVERED' }), till = await staff('cashier', '9000')
    await till.post('/payments/cash', { orderId: c.orderId, tendered: [{ currency: 'USD', amountMinor: 1_650 }] })
    const paid = await r.prisma.payment.findFirstOrThrow({ where: { orderId: c.orderId, status: 'CAPTURED' } })
    await r.db.transaction(() => books.giveBack(paid.id, 'Cancelled'))
    // The whole amount also makes it a refunded order, which is no second message.
    expect(await inbox(c)).toMatchObject([said('refund.done', '$16.50\u2069 in cash', c)])
  })
})
