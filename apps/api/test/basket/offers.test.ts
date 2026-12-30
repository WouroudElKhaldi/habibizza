import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { Promotions } from '../../src/modules/promotions/promotions.ts'
import { restaurant } from '../base/people.ts'
import { need } from '../rules/screens.ts'

let r: Awaited<ReturnType<typeof restaurant>>, boss: Record<string, string>, manager: Record<string, string>
beforeAll(async () => {
  r = await restaurant('offers')
  boss = await r.cookie((await r.staff('owner')).id)
  manager = await r.cookie((await r.staff('manager', r.A)).id)
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())
const rule = (a: { details: Record<string, unknown> | undefined }) => (a.details?.['fields'] as { field: string; rule: string }[] | undefined)?.map((f) => `${f.field} ${f.rule}`)[0]
const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()
const order = async (more: object = {}) => { const id = newId(); await r.prisma.order.create({ data: { id, branchId: r.A, fulfilment: 'PICKUP', currency: 'USD', currencyExponent: 2, subtotalMinor: 1_000n, totalMinor: 1_000n, paymentMethod: 'CASH_ON_PICKUP', contactName: 'Lina Example', contactPhone: '+96100000001', ...more } }); return id }

describe('offers', () => {
  const offer = { name: 'Ten', type: 'PERCENTAGE', value: 1000, startsAt: at(-1) }, post = (body: object, by = boss) => r.ask<{ id: string }>('POST', '/staff/promotions', body, by)
  it('are made and changed whole, only by who may do that for all branches', async () => {
    const a = await post({ ...offer, endsAt: at(5), maxDiscountMinor: 500 }), id = a.json.id
    expect([a.status, a.json]).toMatchObject([201, { value: 1000, isAutomatic: false, isActive: true, maxDiscountMinor: 500 }])
    const b = await r.ask('PATCH', `/staff/promotions/${id}`, { ...offer, name: 'Eleven', isAutomatic: true }, boss)
    expect([b.status, b.json['name'], b.json['isAutomatic'], 'endsAt' in b.json, 'maxDiscountMinor' in b.json]).toEqual([200, 'Eleven', true, false, false])
    expect((await r.ask<{ items: object[] }>('GET', '/staff/promotions', undefined, boss)).json.items).toHaveLength(1)
    expect([(await post(offer, manager)).status, (await post(offer, {})).status, (await r.ask('PATCH', `/staff/promotions/${newId()}`, offer, boss)).status]).toEqual([403, 401, 404])
    expect(await Promise.all([{ value: 10_001 }, { value: 0 }, { type: 'FREE_DELIVERY' }, { type: 'FIXED_AMOUNT', value: 0 }, { endsAt: at(-2) }, { name: ' ' }].map(async (x) => rule(await post({ ...offer, ...x }))))).toEqual(['value range', 'value range', 'value range', 'value range', 'endsAt beforeStart', 'name required'])
    expect((await r.ask('POST', `/staff/promotions/${id}/coupons`, { codes: ['TEN'] }, boss)).status).toBe(422)
  })
  it('codes: each only once in the whole restaurant', async () => {
    const id = (await post(offer)).json.id, codes = (list: string[]) => r.ask<{ items: { code: string }[] }>('POST', `/staff/promotions/${id}/coupons`, { codes: list, maxRedemptions: 5 }, boss)
    expect((await codes(['A-1', 'B-2'])).json.items.map((c) => c.code)).toEqual(['A-1', 'B-2'])
    expect([rule(await codes(['C-3', 'A-1'])), rule(await codes(['lower'])) === undefined, await r.prisma.coupon.count({ where: { promotionId: id } })]).toEqual(['codes taken', false, 2])
    const read = (of: string, by = boss) => r.ask<{ items: { code: string }[] }>('GET', `/staff/promotions/${of}/coupons`, undefined, by)
    expect([(await read(id)).json.items.map((c) => c.code), (await read(newId())).status, (await read(id, manager)).status]).toEqual([['A-1', 'B-2'], 404, 403])
  })
  it('say how many orders got them, without the ones that came to nothing', async () => {
    const id = (await post(offer)).json.id, count = async () => (await r.ask<{ items: { id: string; usedCount: number }[] }>('GET', '/staff/promotions', undefined, boss)).json.items.find((p) => p.id === id)?.usedCount
    expect(await count()).toBe(0)
    for (const status of ['PENDING', 'DELIVERED', 'REFUNDED', 'CANCELLED', 'REJECTED', 'PAYMENT_FAILED']) await order({ promotionId: id, status })
    expect([await count(), (await r.ask('PATCH', `/staff/promotions/${id}`, offer, boss)).json['usedCount']]).toEqual([3, 3])
  })
  it('a code can be switched off and its limit changed, but not below what was used', async () => {
    type Code = { code: string; isActive: boolean; maxRedemptions: number | null; redeemedCount: number }
    const id = (await post(offer)).json.id, set = (body: object, code = 'OFF-1', by = boss, of = id) => r.ask<{ items: Code[] }>('PATCH', `/staff/promotions/${of}/coupons/${code}`, body, by)
    expect((await r.ask<{ items: Code[] }>('POST', `/staff/promotions/${id}/coupons`, { codes: ['OFF-1', 'OFF-2'], maxRedemptions: 5 }, boss)).json.items[0]).toEqual({ code: 'OFF-1', isActive: true, maxRedemptions: 5, redeemedCount: 0 })
    await r.prisma.coupon.update({ where: { code: 'OFF-1' }, data: { redeemedCount: 3 } })
    expect((await set({ isActive: false })).json.items).toEqual([{ code: 'OFF-1', isActive: false, maxRedemptions: 5, redeemedCount: 3 }, { code: 'OFF-2', isActive: true, maxRedemptions: 5, redeemedCount: 0 }])
    await expect(r.app.get(Promotions).find('OFF-1', undefined, new Date())).rejects.toMatchObject({ code: 'COUPON_INVALID', details: { reason: 'ended' } })
    const back = await set({ isActive: true, maxRedemptions: 3 }), none = await set({ maxRedemptions: null })
    expect([back.json.items[0], none.json.items[0]]).toMatchObject([{ isActive: true, maxRedemptions: 3 }, { isActive: true, maxRedemptions: null }])
    expect(rule(await set({ maxRedemptions: 2 }))).toBe('maxRedemptions belowUsed')
    expect([(await set({}, 'NOT-HERE')).status, (await set({}, 'OFF-1', boss, newId())).status, (await set({}, 'OFF-1', manager)).status]).toEqual([404, 404, 403])
  })
})

describe('using a code', () => {
  const coupon = async (more: object = {}, promotion: object = {}) => { const id = newId(); await r.prisma.promotion.create({ data: { id: newId(), name: 'Code', type: 'FIXED_AMOUNT', value: 100n, startsAt: new Date(at(-1)), ...promotion, coupons: { create: { id, code: id.toUpperCase().slice(-12), ...more } } } }); return id }
  const use = async (couponId: string, phone: string, userId?: string) => { const orderId = await order(userId ? { userId } : {}); await r.app.get(Promotions).redeem({ couponId, orderId, phone, discountMinor: 100n, ...(userId ? { userId } : {}) }); return orderId }
  const why = (e: unknown) => (e as { details?: { reason?: string } }).details?.reason ?? String(e)
  const count = async (id: string) => { const c = await r.prisma.coupon.findUniqueOrThrow({ where: { id }, include: { _count: { select: { redemptions: { where: { releasedAt: null } } } } } }); return [c.redeemedCount, c._count.redemptions] }

  it('100 people at once with a code for 10: exactly 10', async () => {
    const id = await coupon({ maxRedemptions: 10 }), all = await Promise.allSettled(Array.from({ length: 100 }, (_, i) => use(id, `+9610000${String(i).padStart(4, '0')}`)))
    const no = all.flatMap((x) => (x.status === 'rejected' ? [why(x.reason)] : []))
    expect([all.length - no.length, new Set(no), await count(id)]).toEqual([10, new Set(['usedUp']), [10, 10]])
  }, 60_000)
  it('one person at once with ten phones of theirs: once, and again after the order was given up', async () => {
    const id = await coupon(), all = await Promise.allSettled(Array.from({ length: 10 }, () => use(id, '+96100000777'))), won = all.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []))
    expect([won.length, new Set(all.flatMap((x) => (x.status === 'rejected' ? [why(x.reason)] : []))), await count(id)]).toEqual([1, new Set(['alreadyUsed']), [1, 1]])
    await Promise.all([r.app.get(Promotions).giveBack(need(won[0])), r.app.get(Promotions).giveBack(need(won[0]))])
    expect(await count(id)).toEqual([0, 0])
    await use(id, '+96100000777')
    // The same person with an account and another number.
    const { id: user } = await r.customer(), second = await coupon()
    await use(second, '+96100000001', user)
    await expect(use(second, '+96100000002', user)).rejects.toMatchObject({ details: { reason: 'alreadyUsed' } })
    expect(JSON.stringify(await r.prisma.couponRedemption.findMany(), (_, v: unknown) => (typeof v === 'bigint' ? Number(v) : v))).not.toContain('+961')
  })
  it('not before, not after, not when it is off', async () => {
    const reasons = await Promise.all([coupon({}, { startsAt: new Date(at(1)) }), coupon({}, { endsAt: new Date(at(-0.5)) }), coupon({}, { isActive: false }), coupon({ isActive: false })].map(async (c, i) => use(await c, `+9610000099${i}`).then(() => 'used', why)))
    expect(reasons).toEqual(['notStarted', 'ended', 'ended', 'usedUp'])
  })
})

describe('where we deliver', () => {
  const box = (x: number, y: number, size: number) => ({ type: 'Polygon', coordinates: [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]] })
  const zone = (more: object = {}) => ({ name: 'Hamra', polygon: box(35.6, 33.8, 0.2), feeMinor: 300, minOrderMinor: 1500, etaMinMinutes: 25, etaMaxMinutes: 40, ...more }), put = (items: object[], by = boss, id = r.A) => r.ask('PUT', `/staff/branches/${id}/zones`, { items }, by)
  const quote = async (longitude: number, latitude = 33.9) => { const a = await r.ask('POST', '/delivery/quote', { latitude, longitude }); return a.status === 200 ? a.json : a.code }
  it('a circle, then the drawn areas, then a circle again', async () => {
    await r.prisma.branch.update({ where: { id: r.B }, data: { latitude: 34.4, longitude: 35.8 } })
    expect([await quote(35.51), await quote(35.7), await quote(0, 0)]).toEqual([{ branchId: r.A, feeMinor: 0, minOrderMinor: 0, etaMinMinutes: 27, etaMaxMinutes: 37 }, 'OUT_OF_ZONE', 'OUT_OF_ZONE'])
    expect((await put([zone()], manager)).status).toBe(200)
    expect([await quote(35.51), await quote(35.7)]).toEqual(['OUT_OF_ZONE', { branchId: r.A, feeMinor: 300, minOrderMinor: 1500, etaMinMinutes: 25, etaMaxMinutes: 40 }])
    const { id } = await r.prisma.deliveryZone.findFirstOrThrow({ where: { branchId: r.A } })
    expect((await put([zone({ id, feeMinor: 100 }), zone({ polygon: box(35.69, 33.89, 0.02), feeMinor: 50, priority: 2 })])).status).toBe(200)
    expect([await quote(35.7), await quote(35.65), await r.prisma.deliveryZone.count({ where: { id } })]).toMatchObject([{ feeMinor: 50 }, { feeMinor: 100 }, 1])
    const read = (by: Record<string, string>, of = r.A) => r.ask<{ items: object[] }>('GET', `/staff/branches/${of}/zones`, undefined, by), saved = (await read(manager)).json.items
    expect(saved).toMatchObject([{ feeMinor: 50, priority: 2 }, { id, feeMinor: 100, minOrderMinor: 1500, polygon: box(35.6, 33.8, 0.2) }])
    // What was read can be saved again as it is.
    expect([(await put(saved)).status, (await read(manager)).json.items, (await read(manager, r.B)).status]).toEqual([200, saved, 404])
    expect([(await put([])).status, await quote(35.51)]).toMatchObject([200, { feeMinor: 0 }])
  })
  it('refuses areas that are none, and other branches', async () => {
    expect(await Promise.all([[zone({ polygon: { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]] } })], [zone(), zone({ etaMaxMinutes: 10 })], [zone({ name: '' })], [zone({ id: newId() })]].map(async (x) => rule(await put(x))))).toEqual(['items.0.polygon crosses', 'items.1.etaMaxMinutes range', 'items.0.name required', 'items unknownId'])
    expect([(await put([zone()], manager, r.B)).status, (await put([zone()], boss, newId())).status, (await put([zone()], {})).status]).toEqual([404, 404, 401])
  })
})

describe('addresses', () => {
  type Address = { id: string; label: string; isDefault: boolean; line2?: string }
  const home = { label: 'Home', line1: 'Street 1', area: 'Hamra', city: 'Beirut', countryCode: 'LB', latitude: 33.9, longitude: 35.5 }
  const signedIn = async () => { const { id } = await r.customer(), session = newId(); await r.prisma.session.create({ data: { id: session, userId: id, refreshTokenHash: sha256(newToken()), expiresAt: new Date(at(1)) } }); return { authorization: `Bearer ${makeAccess(r.keys, id, session)}` } }
  it('always one default, and nobody reaches those of others', async () => {
    const me = await signedIn(), other = await signedIn(), post = (body: object, by: Record<string, string> = me) => r.ask<Address>('POST', '/me/addresses', body, by), list = async (by = me) => (await r.ask<{ items: Address[] }>('GET', '/me/addresses', undefined, by)).json.items
    const first = await Promise.all([post(home), post({ ...home, label: 'Work', line2: 'Floor 2' })])
    expect([first.map((a) => a.status), (await list()).filter((a) => a.isDefault).length]).toEqual([[201, 201], 1])
    const third = (await post({ ...home, label: 'Beach', isDefault: true })).json
    expect((await list()).map((a) => a.isDefault)).toEqual([true, false, false])
    // A default is changed by choosing another one, never by having none.
    expect((await r.ask<Address>('PATCH', `/me/addresses/${third.id}`, { ...home, label: 'Sea', isDefault: false }, me)).json).toMatchObject({ label: 'Sea', isDefault: true })
    expect(await Promise.all([r.ask('PATCH', `/me/addresses/${third.id}`, home, other), r.ask('DELETE', `/me/addresses/${third.id}`, undefined, other), post(home, {})].map(async (x) => (await x).status))).toEqual([404, 404, 401])
    expect((await r.ask('DELETE', `/me/addresses/${third.id}`, undefined, me)).status).toBe(204)
    expect([(await list()).map((a) => a.isDefault), await list(other), await r.prisma.address.count({ where: { id: third.id } })]).toEqual([[true, false], [], 0])
    expect([rule(await post({ ...home, line1: '  ' })), (await post({ ...home, latitude: 91 })).status]).toEqual(['line1 required', 422])
  })
})
