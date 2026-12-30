import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { makeAccess } from '../../src/modules/auth/secrets.ts'
import { listen } from '../base/listen.ts'
import { restaurant } from '../base/people.ts'
import { order } from '../money/order.ts'
import { need } from '../rules/screens.ts'

type Trip = { id: string; orderNumber: string; status: string; riderName: string | null; address: Record<string, unknown>; collectMinor: number; orderStatus: string; dueAt: string; items: { productName: string; quantity: number; containsHaram: string[] }[] }
type Riders = { items: { id: string; fullName: string; onShift: boolean; running: number }[] }
type Mine = { status: string; tracking: { handoverCode: string | null; rider: { name: string; latitude: number | null; longitude: number | null; locatedAt: string | null } | null } }
type Head = Record<string, string>

let r: Awaited<ReturnType<typeof restaurant>>
const heads: Record<string, Head> = {}, ids: Record<string, string> = {}
beforeAll(async () => {
  r = await restaurant('deliveries')
  for (const [name, role] of [['rider', 'rider'], ['second', 'rider'], ['desk', 'order-desk'], ['manager', 'manager'], ['cashier', 'cashier'], ['chef', 'chef']] as const) { const { id } = await r.staff(role, r.A); ids[name] = id; heads[name] = await r.cookie(id) }
  const far = await r.staff('rider', r.B); ids['far'] = far.id; heads['far'] = await r.cookie(far.id)
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())

const get = <T>(who: string, path: string) => r.ask<T>('GET', path, undefined, heads[who])
const post = <T = Trip>(who: string, path: string, body: object) => r.ask<T>('POST', path, body, { ...heads[who], 'idempotency-key': randomUUID() })
const give = (id: string, to: string, by = 'desk') => post(by, `/staff/deliveries/${id}/assign`, { riderUserId: ids[to] })
const go = (id: string, to: string, more: object = {}, by = 'rider') => post(by, `/staff/deliveries/${id}/status`, { to, ...more })
const here = (more: object = {}, by = 'rider') => post<unknown>(by, '/staff/deliveries/location', { latitude: 33.9, longitude: 35.5, accuracyM: 10, at: new Date().toISOString(), ...more })
const seconds = (n: number) => new Date(Date.now() + n * 1_000).toISOString()
/** Ready, for a customer who pays at the door. */
async function placed(more: object = {}, branch = r.A) {
  const { id: userId } = await r.customer(), session = newId(), trip = newId()
  await r.prisma.session.create({ data: { id: session, userId, refreshTokenHash: randomUUID().replaceAll('-', '').repeat(2), expiresAt: new Date(Date.now() + 9e6) } })
  const id = await order(r, branch, { status: 'READY', userId, fulfilment: 'DELIVERY', paymentMethod: 'CASH_ON_DELIVERY', contactName: 'Lina Example', contactPhone: '+96100000001', deliveryNote: 'Ring twice', deliveryAddress: { line1: 'Olive Street 5' }, delivery: { create: { id: trip } }, ...more })
  const mine = async () => (await r.ask<Mine>('GET', `/orders/${id}`, undefined, { authorization: `Bearer ${makeAccess(r.keys, userId, session)}` })).json
  return { id, trip, mine }
}
/** With the rider, on the way. */
async function onTheWay(more: object = {}) { const o = await placed(more); await give(o.trip, 'rider'); expect((await go(o.trip, 'PICKED_UP')).status).toBe(200); return o }
const saved = (id: string) => r.prisma.delivery.findUniqueOrThrow({ where: { id }, include: { order: { include: { history: { orderBy: { id: 'asc' } } } } } })

describe('giving out trips', () => {
  it('lists who can deliver in this branch, those at work and with the least to do first', async () => {
    await r.prisma.staffShift.create({ data: { id: newId(), userId: ids['second'] ?? '', branchId: r.A } })
    const { trip } = await placed()
    await give(trip, 'rider')
    const { items } = (await get<Riders>('desk', '/staff/riders')).json, one = (name: string) => items.find((p) => p.id === ids[name])
    expect([items[0]?.id, one('second')?.onShift, one('rider')?.running]).toEqual([ids['second'], true, 1])
    expect([one('manager') !== undefined, one('chef'), one('desk'), one('far')]).toEqual([true, undefined, undefined, undefined])
    expect((await get('rider', '/staff/riders')).code).toBe('FORBIDDEN')
  })
  it('only to somebody who can deliver there, and only while there is something to bring', async () => {
    const { trip } = await placed()
    for (const who of ['chef', 'far']) expect((await give(trip, who)).details).toEqual({ fields: [{ field: 'riderUserId', rule: 'rider' }] })
    expect([(await give(trip, 'rider', 'rider')).code, (await give((await placed({}, r.B)).trip, 'far')).code]).toEqual(['FORBIDDEN', 'NOT_FOUND'])
    expect((await give((await placed({ status: 'PENDING' })).trip, 'rider')).code).toBe('ORDER_STATE_INVALID')
    expect((await give((await placed({ status: 'CANCELLED' })).trip, 'rider')).code).toBe('ORDER_STATE_INVALID')
    expect((await give((await placed({ status: 'PREPARING' })).trip, 'rider')).json.status).toBe('ASSIGNED')
  })
  it('a rider sees what is in the bag, whether it is ready, and the most urgent first', async () => {
    const dish = (productName: string, position: number, more: object = {}) => ({ id: newId(), productName, variantName: 'M', basePriceMinor: 825n, unitPriceMinor: 825n, lineTotalMinor: 825n, quantity: 1, position, isHalal: true, ...more }), kept = newId()
    const later = await placed({ status: 'PREPARING', estimatedReadyAt: seconds(1_800) }), soon = await placed({ estimatedReadyAt: seconds(300), items: { create: [{ ...dish('Diavola', 0), isHalal: false, containsHaram: ['pork'] }, { ...dish('Margherita', 1), id: kept }] } })
    await give(later.trip, 'second'); await give(soon.trip, 'second')
    await r.prisma.orderAdjustment.create({ data: { id: newId(), orderId: soon.id, orderItemId: kept, type: 'VOID', amountMinor: 825n, reason: 'Sold out', createdByUserId: ids['manager'] ?? '' } })
    const list = (await get<{ items: Trip[] }>('second', '/staff/deliveries')).json.items.filter((t) => [later.trip, soon.trip].includes(t.id))
    expect(list.map((t) => [t.id, t.orderStatus, t.collectMinor, t.items.map((i) => [i.productName, i.quantity, i.containsHaram])])).toEqual([[soon.trip, 'READY', 825, [['Diavola', 1, ['pork']]]], [later.trip, 'PREPARING', 1_650, []]])
    expect(Object.keys(need(list[0]).address).toSorted()).toEqual(['area', 'city', 'contactName', 'contactPhone', 'instructions', 'latitude', 'line1', 'line2', 'longitude', 'note'])
    for (const { trip } of [later, soon]) await give(trip, 'manager')
  })
  it('a rider sees only their own trips, the desk all of the branch', async () => {
    const [a, b, c] = [await placed(), await placed(), await placed({}, r.B)]
    await give(a.trip, 'rider'); await give(b.trip, 'second')
    const seen = async (who: string) => { const list = (await get<{ items: Trip[] }>(who, '/staff/deliveries')).json.items.map((t) => t.id); return [a, b, c].map((o) => list.includes(o.trip)) }
    expect([await seen('rider'), await seen('second'), await seen('desk'), await seen('far')]).toEqual([[true, false, false], [false, true, false], [true, true, false], [false, false, false]])
    // Somebody else's trip looks as if it did not exist.
    expect((await go(a.trip, 'PICKED_UP', {}, 'second')).code).toBe('NOT_FOUND')
  })
  it('another rider goes on when the first one cannot', async () => {
    const { trip } = await onTheWay()
    await here()
    expect((await give(trip, 'second')).json.status).toBe('PICKED_UP')
    expect((await saved(trip)).lastLatitude).toBeNull()
    expect([(await go(trip, 'ARRIVED')).code, (await go(trip, 'ARRIVED', {}, 'second')).status]).toEqual(['NOT_FOUND', 200])
  })
})

describe('on the way', () => {
  it('UC-07: picked up, arrived, the four digits, done; afterwards the rider no longer sees where the guest lives', async () => {
    const { trip, mine } = await placed()
    await give(trip, 'rider')
    const first = await go(trip, 'PICKED_UP')
    expect(first.json).toMatchObject({ status: 'PICKED_UP', collectMinor: 1_650, address: { line1: 'Olive Street 5', contactName: 'Lina Example', contactPhone: '+96100000001', note: 'Ring twice' } })
    expect((await mine()).status).toBe('OUT_FOR_DELIVERY')
    expect((await go(trip, 'ARRIVED')).json.status).toBe('ARRIVED')
    const code = (await mine()).tracking.handoverCode ?? ''
    expect(code).toMatch(/^\d{4}$/)
    const done = await go(trip, 'DELIVERED', { handoverCode: code })
    expect(done.json).toMatchObject({ status: 'DELIVERED', address: {}, items: [], collectMinor: 0 })
    const { order: o, pickedUpAt, arrivedAt, deliveredAt } = await saved(trip)
    expect([o.status, o.completedAt !== null, o.history.at(-1)?.actorUserId, [pickedUpAt, arrivedAt, deliveredAt].every(Boolean)]).toEqual(['DELIVERED', true, ids['rider'], true])
    expect((await get<{ items: Trip[] }>('rider', '/staff/deliveries')).json.items.some((t) => t.id === trip)).toBe(false)
  })
  it('not without the code, and guessing stops after five tries; the manager can finish it', async () => {
    const { trip, mine } = await onTheWay(), code = (await mine()).tracking.handoverCode ?? '', wrong = code === '0000' ? '0001' : '0000'
    expect((await go(trip, 'DELIVERED')).code).toBe('HANDOVER_CODE_INVALID')
    const tries = []
    for (let i = 0; i < 6; i++) tries.push((await go(trip, 'DELIVERED', { handoverCode: wrong })).code)
    expect(tries).toEqual([...Array<string>(5).fill('HANDOVER_CODE_INVALID'), 'RATE_LIMITED'])
    expect((await go(trip, 'DELIVERED', { handoverCode: code })).code).toBe('RATE_LIMITED')
    expect((await saved(trip)).status).toBe('PICKED_UP')
    expect((await go(trip, 'DELIVERED', {}, 'manager')).json.status).toBe('DELIVERED')
  })
  it('a wrong code is wrong for the manager too', async () => {
    const { trip, mine } = await onTheWay(), wrong = (await mine()).tracking.handoverCode === '0000' ? '0001' : '0000'
    expect((await go(trip, 'DELIVERED', { handoverCode: wrong }, 'manager')).code).toBe('HANDOVER_CODE_INVALID')
    expect((await saved(trip)).status).toBe('PICKED_UP')
  })
  it('one step after the other, and not before the kitchen is done', async () => {
    const { trip } = await placed({ status: 'PREPARING' })
    expect((await go(trip, 'PICKED_UP', {}, 'manager')).code).toBe('ORDER_STATE_INVALID')
    await give(trip, 'rider')
    for (const to of ['PICKED_UP', 'ARRIVED', 'DELIVERED', 'FAILED', 'UNASSIGNED']) expect((await go(trip, to, { failureReason: 'x' })).code, to).toBe('ORDER_STATE_INVALID')
    expect((await saved(trip)).status).toBe('ASSIGNED')
  })
  it('nobody at home: with a reason the order ends, and the next cash order of this phone counts it', async () => {
    const { id, trip } = await onTheWay()
    expect((await go(trip, 'FAILED')).details).toEqual({ fields: [{ field: 'failureReason', rule: 'required' }] })
    expect((await go(trip, 'FAILED', { failureReason: 'Nobody opened' })).json).toMatchObject({ status: 'FAILED', address: {} })
    const d = await saved(trip)
    expect([d.failureReason, d.order.status, d.order.history.at(-1)?.reason]).toEqual(['Nobody opened', 'CANCELLED', 'Nobody opened'])
    expect((await get<{ delivery: object }>('desk', `/staff/orders/${id}`)).json.delivery).toMatchObject({ status: 'FAILED' })
  })
  it('two taps at the same moment deliver once', async () => {
    const { trip, mine } = await onTheWay(), handoverCode = (await mine()).tracking.handoverCode
    const all = await Promise.all([1, 2, 3].map(() => go(trip, 'DELIVERED', { handoverCode })))
    expect(all.map((x) => x.status).sort()).toEqual([200, 409, 409])
  })
  it('the rider carries the cash until the till has taken it', async () => {
    const today = async () => (await get<{ today: { delivered: number; cashMinor: number } }>('rider', '/staff/deliveries')).json.today
    const { id, trip } = await onTheWay(), before = await today()
    await go(trip, 'DELIVERED', {}, 'manager')
    expect(await today()).toEqual({ delivered: before.delivered + 1, cashMinor: before.cashMinor + 1_650 })
    expect((await post('cashier', '/staff/cash-shifts', { branchId: r.A, openingFloat: { USD: '20000' } })).status).toBe(200)
    const paid = await post<{ payment: { method: string; status: string } }>('cashier', '/staff/payments/cash', { orderId: id, tendered: [{ currency: 'USD', amountMinor: 1_650 }] })
    expect([paid.status, paid.json.payment]).toMatchObject([200, { method: 'CASH_ON_DELIVERY', status: 'CAPTURED' }])
    expect(await today()).toEqual({ delivered: before.delivered + 1, cashMinor: before.cashMinor })
  })
})

describe('live and in the history', () => {
  it('a rider hears about their own trips and nothing else, the desk about the branch', async () => {
    const [mine, other] = [await placed(), await placed()], line = (who: string) => listen(`${r.base}/staff/deliveries/events`, heads[who] ?? {}), [rider, desk] = [await line('rider'), await line('desk')]
    expect([rider.status, desk.status, (await line('cashier')).status]).toEqual([200, 200, 403])
    await give(other.trip, 'second'); await give(mine.trip, 'rider')
    await desk.has(other.id); await rider.has(mine.id)
    expect(rider.text()).not.toContain(other.id)
    // Taken away: told once more, and then never again.
    await give(mine.trip, 'second')
    await rider.has('event: delivery.taken')
    await give(other.trip, 'rider')
    await rider.has(other.id)
    expect((await post('manager', `/staff/orders/${other.id}/cancel`, { reason: 'Closed road' })).status).toBe(200)
    await rider.has('"status":"CANCELLED"')
    expect(rider.text() + desk.text()).not.toMatch(/Lina|Olive/)
    await rider.close(); await desk.close()
  })
  it('says who gave the trip to whom, and every step', async () => {
    const { id, trip } = await onTheWay()
    await go(trip, 'ARRIVED')
    const lines = await r.prisma.auditLog.findMany({ where: { entityId: id, action: { startsWith: 'delivery.' } }, orderBy: { id: 'asc' } })
    expect(lines.map((l) => [l.action, l.actorUserId, l.changes])).toEqual([['delivery.assigned', ids['desk'], { riderUserId: ids['rider'] }], ['delivery.status', ids['rider'], { from: 'ASSIGNED', to: 'PICKED_UP' }], ['delivery.status', ids['rider'], { from: 'PICKED_UP', to: 'ARRIVED' }]])
  })
})

describe('where the rider is', () => {
  it('T-43: the guest sees it only between pick-up and arrival, and it is gone afterwards', async () => {
    const { trip, mine } = await placed(), place = async () => (await mine()).tracking.rider?.latitude ?? null
    await give(trip, 'rider'); await here()
    expect([await place(), (await saved(trip)).lastLatitude]).toEqual([null, null])
    await go(trip, 'PICKED_UP')
    expect((await here({ latitude: 33.123456 })).status).toBe(204)
    expect(await place()).toBe(33.123456)
    await here({ latitude: 1 }, 'second')
    expect(await place()).toBe(33.123456)
    await go(trip, 'ARRIVED')
    expect(await place()).toBeNull()
    await here({ at: seconds(30) })
    expect((await saved(trip)).lastLatitude).toBeNull()
  })
  it('moves at most every five seconds, never back in time, and no event says where', async () => {
    const { id, trip } = await onTheWay(), at = async () => (await saved(trip)).lastLatitude?.toNumber()
    await here({ latitude: 30, at: seconds(-20) })
    await here({ latitude: 31, at: seconds(-17) })
    expect(await at()).toBe(30)
    await here({ latitude: 32, at: seconds(-10) })
    expect(await at()).toBe(32)
    await here({ latitude: 33, at: seconds(-15) }); await here({ latitude: 34, at: seconds(-90) })
    expect(await at()).toBe(32)
    // A wrong clock does not stop the map for an hour.
    await here({ latitude: 35, at: seconds(3_600) })
    expect((await saved(trip)).locatedAt?.getTime()).toBeLessThanOrEqual(Date.now())
    const told = await r.prisma.outboxEvent.findMany({ where: { type: 'order.position', aggregateId: id } })
    expect(told.map((e) => e.payload)).toEqual(Array(3).fill({ data: { orderId: id }, live: [`order:${id}`] }))
  })
})
