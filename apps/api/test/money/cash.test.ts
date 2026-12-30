import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { restaurant } from '../base/people.ts'
import { order } from './order.ts'

type Shift = { id: string; openedAt: string; closedAt: string | null; openingFloat: Record<string, string>; expectedCash: Record<string, string> | null; countedCash: Record<string, string> | null; error?: { code: string } }
let r: Awaited<ReturnType<typeof restaurant>>
beforeAll(async () => { r = await restaurant('money_cash'); await r.prisma.restaurant.updateMany({ data: { cashCurrency: 'LBP' } }) })
afterAll(() => r.app.close())

/** Somebody at a till. Every call is a new tap. */
async function at(key: string, branchId: string | null) {
  const { id } = await r.staff(key, branchId), headers = await r.cookie(id)
  const tap = <T = Shift>(method: string, path: string, body?: unknown, tapNumber = randomUUID()) => r.ask<T>(method, `/staff/cash-shifts${path}`, body, { ...headers, 'idempotency-key': tapNumber })
  return { id, tap, open: (USD: string, LBP: string, where = r.A) => tap('POST', '', { branchId: where, openingFloat: { USD, LBP } }), now: async () => { const x = await tap('GET', '/current'); return { ...x, json: x.json['drawer'] as typeof x.json } }, move: (type: string, amountMinor: number, currency = 'USD') => tap('POST', '/current/movements', { type, amountMinor, currency, reason: 'Napkins' }), close: (USD: string, LBP: string) => tap('POST', '/current/close', { countedCash: { USD, LBP } }) }
}
const paid = async (shiftId: string, userId: string, tendered: object, changeGiven: object) => r.prisma.payment.create({ data: { id: newId(), orderId: await order(r, r.A), method: 'CASH_ON_PICKUP', status: 'CAPTURED', provider: 'cash', amountMinor: 1_650n, currency: 'USD', tendered, changeGiven, exchangeRate: '89500', cashShiftId: shiftId, collectedByUserId: userId, capturedAt: new Date() } })

describe('a drawer', () => {
  it('AC-21: counts both currencies, and whoever counts hears the sum only afterwards', async () => {
    const c = await at('cashier', r.A), s = (await c.open('5000', '500000')).json
    expect(s).toMatchObject({ closedAt: null, expectedCash: null, countedCash: null, openingFloat: { USD: '5000', LBP: '500000' } })
    await paid(s.id, c.id, { USD: '2000' }, { USD: '300', LBP: '45000' })
    await paid(s.id, c.id, { USD: '0', LBP: '1790000' }, {})
    for (const step of [await c.move('PAY_IN', 1_000), await c.move('PAY_OUT', 200_000, 'LBP'), await c.move('DROP', 4_000), await c.now()]) expect([step.status, step.json.expectedCash]).toEqual([200, null])
    const done = await c.close('3600', '2045000')
    expect(done.json).toMatchObject({ expectedCash: { USD: '3700', LBP: '2045000' }, countedCash: { USD: '3600', LBP: '2045000' } })
    expect(done.json.closedAt).not.toBeNull()
    expect((await c.now()).json).toBeNull()
    // The manager is told that something is wrong, not what: everybody in the branch hears this line.
    expect((await r.prisma.outboxEvent.findMany({ where: { type: 'cash.difference' } })).map((e) => [e.aggregateId, e.payload])).toEqual([[s.id, { data: {}, live: [`branch:${r.A}`] }]])
    expect((await r.prisma.auditLog.findFirstOrThrow({ where: { action: 'cash.closed', entityId: s.id } })).changes).toMatchObject({ difference: { USD: '-100' } })
  })
  it('that is right disturbs nobody', async () => {
    const c = await at('cashier', r.A), before = await r.prisma.outboxEvent.count(), s = (await c.open('100', '0')).json
    expect((await c.close('100', '0')).json.expectedCash).toEqual({ USD: '100', LBP: '0' })
    expect([await r.prisma.outboxEvent.count(), s.closedAt]).toEqual([before, null])
  })
  it('shows its sum to whoever may read the list of changes', async () => {
    const m = await at('manager', r.A)
    expect((await m.open('700', '0')).json.expectedCash).toEqual({ USD: '700', LBP: '0' })
    expect((await m.move('PAY_OUT', 200)).json.expectedCash).toEqual({ USD: '500', LBP: '0' })
    await m.close('500', '0')
  })
  it('gives nothing away when more is taken out than there is', async () => {
    const c = await at('cashier', r.A)
    await c.open('100', '0')
    const r1 = await c.move('PAY_OUT', 99_999)
    expect([r1.status, r1.json.expectedCash]).toEqual([200, null])
    await c.close('0', '0')
  })
  it('remembers what the one before it was counted at, once', async () => {
    const B = r.B, [first, second, third] = [await at('cashier', B), await at('cashier', B), await at('cashier', B)]
    const s = (await first.open('9000', '0', B)).json
    await first.close('8000', '1000')
    const next = await Promise.all([second.open('7500', '1000', B), third.open('100', '0', B)]), rows = await r.prisma.cashShift.findMany({ where: { id: { in: next.map((n) => n.json.id) } } })
    expect(rows.map((x) => x.followsShiftId).sort()).toEqual([s.id, null].sort())
    expect(rows.find((x) => x.followsShiftId)?.openingExpected).toEqual({ USD: '8000', LBP: '1000' })
    const m = await r.staff('manager', B), seen = await r.ask<{ items: Record<string, unknown>[]; nextCursor: string | null }>('GET', '/staff/cash-shifts?limit=2', undefined, await r.cookie(m.id)), rest = await r.ask<typeof seen.json>('GET', `/staff/cash-shifts?cursor=${seen.json.nextCursor}`, undefined, await r.cookie(m.id))
    expect(seen.json.items.map((x) => [x['difference'], x['branchId']])).toEqual([[null, B], [null, B]])
    expect(seen.json.items.map((x) => x['previousCount'])).toContainEqual({ USD: '8000', LBP: '1000' })
    expect(rest.json.items).toMatchObject([{ id: s.id, cashier: { id: first.id }, expectedCash: { USD: '9000', LBP: '0' }, difference: { USD: '-1000', LBP: '1000' }, previousCount: null }])
    expect((await r.ask('GET', '/staff/cash-shifts', undefined, await r.cookie(first.id))).code).toBe('FORBIDDEN')
  })
  it('is one per person, also with 8 taps at once, and one tap is one movement', async () => {
    const c = await at('cashier', r.A), all = await Promise.all(Array.from({ length: 8 }, () => c.open('0', '0')))
    expect(all.map((x) => x.code ?? x.status).sort()).toEqual([200, ...Array.from({ length: 7 }, () => 'SHIFT_ALREADY_OPEN')])
    const key = randomUUID(), body = { type: 'PAY_IN', amountMinor: 500, currency: 'USD', reason: 'Coins' }
    for (let i = 0; i < 3; i++) await c.tap('POST', '/current/movements', body, key)
    expect((await c.close('500', '0')).json.expectedCash).toEqual({ USD: '500', LBP: '0' })
  })
  it('refuses the wrong place, person, currency and moment', async () => {
    const c = await at('cashier', r.A), chef = await at('chef', r.A)
    expect((await c.open('0', '0', r.B)).code).toBe('NOT_FOUND')
    expect((await chef.open('0', '0')).code).toBe('FORBIDDEN')
    expect((await c.move('PAY_IN', 5)).code).toBe('NO_OPEN_SHIFT')
    expect((await c.close('0', '0')).code).toBe('NO_OPEN_SHIFT')
    for (const openingFloat of [{ USD: '0' }, { USD: '0', LBP: '0', EUR: '1' }, { USD: '-5', LBP: '0' }, { USD: '1.5', LBP: '0' }]) expect((await c.tap('POST', '', { branchId: r.A, openingFloat })).code).toBe('VALIDATION_FAILED')
    await c.open('0', '0')
    expect((await c.move('PAY_IN', 5, 'EUR')).code).toBe('VALIDATION_FAILED')
    const forgot = await c.tap('POST', '/current/close', { countedCash: { USD: '0' } })
    expect([forgot.code, forgot.details]).toEqual(['VALIDATION_FAILED', { fields: [{ field: 'countedCash.LBP', rule: 'required' }] }])
    expect((await c.tap('GET', `/current?branchId=${r.B}`)).json).toEqual({ drawer: null })
    await c.close('0', '0')
  })
  it('that somebody forgot is counted by a manager, with a reason, and never by the owner of the drawer', async () => {
    const c = await at('cashier', r.A), m = await at('manager', r.A), elsewhere = await at('manager', r.B), { id } = (await c.open('5000', '0')).json, for_ = (who: typeof m, body: object = {}, at = id) => who.tap('POST', `/${at}/close`, { countedCash: { USD: '4900', LBP: '0' }, reason: 'Went home', ...body })
    await paid(id, c.id, { USD: '2000' }, { USD: '300' })
    expect([(await for_(c)).code, (await for_(elsewhere)).code, (await for_(m, {}, newId())).code, (await for_(m, { reason: ' ' })).code]).toEqual(['FORBIDDEN', 'NOT_FOUND', 'NOT_FOUND', 'VALIDATION_FAILED'])
    const own = (await m.open('100', '0')).json
    expect((await for_(m, {}, own.id)).code).toBe('SAME_PERSON')
    await m.close('100', '0')
    // Two managers at once, and the cashier who comes back at that moment: one count.
    const all = await Promise.all([for_(m), for_(await at('manager', r.A)), c.close('6700', '0')])
    expect(all.map((x) => x.status).toSorted()).toEqual([200, 409, 409])
    const late = (await (await c.open('0', '0')).json).id, done = await for_(m, {}, late)
    expect([done.status, done.json.expectedCash, done.json.countedCash]).toEqual([200, { USD: '0', LBP: '0' }, { USD: '4900', LBP: '0' }])
    const log = await r.prisma.auditLog.findFirstOrThrow({ where: { action: 'cash.closedFor', entityId: late } })
    expect([log.actorUserId, log.changes]).toEqual([m.id, expect.objectContaining({ cashierUserId: c.id, reason: 'Went home', difference: { USD: '4900' } })])
    expect((await r.prisma.outboxEvent.count({ where: { type: 'cash.difference', aggregateId: late } }))).toBe(1)
    // The person can work again.
    expect((await c.open('4900', '0')).status).toBe(200)
    await c.close('4900', '0')
  })
  it('that was counted never changes again, whatever writes to the database', async () => {
    const c = await at('cashier', r.A), { id } = (await c.open('0', '0')).json
    await c.move('PAY_IN', 5)
    const before = await r.prisma.cashMovement.findFirstOrThrow({ where: { shiftId: id } })
    await expect(r.prisma.cashMovement.update({ where: { id: before.id }, data: { amountMinor: 1n } })).rejects.toThrow()
    await c.close('5', '0')
    await expect(paid(id, c.id, { USD: '100' }, {})).rejects.toThrow(/has been counted/)
    await expect(r.prisma.cashMovement.create({ data: { id: newId(), shiftId: id, type: 'PAY_OUT', amountMinor: 5n, currency: 'USD', reason: 'late' } })).rejects.toThrow(/has been counted/)
    await expect(r.prisma.cashShift.update({ where: { id }, data: { countedCash: { USD: '9' } } })).rejects.toThrow()
    await expect(r.prisma.cashShift.delete({ where: { id } })).rejects.toThrow()
  })
  it('counted while money comes in holds that money, or the money waits for the next drawer', async () => {
    const c = await at('cashier', r.A), { id } = (await c.open('0', '0')).json
    const [sale, done] = await Promise.all([paid(id, c.id, { USD: '100' }, {}).then(() => 100, () => 0), c.close('0', '0')])
    expect(done.json.expectedCash).toEqual({ USD: String(sale), LBP: '0' })
  })
})
