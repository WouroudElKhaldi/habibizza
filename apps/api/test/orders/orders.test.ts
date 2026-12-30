import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { lateOrders } from '../../src/modules/orders/end.ts'
import { Desk } from '../../src/modules/orders/desk.ts'
import { Promotions } from '../../src/modules/promotions/promotions.ts'
import { listen as hear } from '../base/listen.ts'
import { restaurant } from '../base/people.ts'
import { order } from '../money/order.ts'

type Line = { id: string; productName: string; productNameAr: string | null; choices: string[]; choicesAr: string[]; removed: string[]; kitchenStage: string }
type Order = { id: string; orderNumber: string; status: string; canCancel: boolean; rejectReason: string | null; paymentStatus: string | null; items: Line[]; timeline: { status: string }[]; tracking: { stage: string | null; stageExpectedSec: number | null; etaAt: string | null; rider: object | null; handoverCode: string | null } }
type StaffOrder = { order: Order; version: number; contactPhone: string | null; deliveryAddress: object | null; history: { toStatus: string; actor: string; reason: string | null }[]; payments: { status: string }[] }
type Dish = { id: string; stage: string; dueAt: string; name: string; tableNumber: string | null; choices: { name: string; isRemoval: boolean; portion: string }[] }
type Head = Record<string, string>

let r: Awaited<ReturnType<typeof restaurant>>, pizza: string, cola: string
const heads: Record<string, Head> = {}, MIN = 60_000
beforeAll(async () => {
  r = await restaurant('orders_desk', { rhythm: { beat: 100, check: 200 } })
  for (const key of ['owner', 'manager', 'cashier', 'waiter', 'chef']) heads[key] = await r.cookie((await r.staff(key, key === 'owner' ? null : r.A)).id)
  heads['elsewhere'] = await r.cookie((await r.staff('manager', r.B)).id)
  const crust = newId()
  await r.prisma.ingredient.create({ data: { id: crust, key: 'hand-tossed', name: 'Hand tossed', kind: 'crust', allergens: ['gluten'] } })
  pizza = newId(); cola = newId()
  await r.prisma.product.create({ data: { id: pizza, slug: 'margherita', name: 'Margherita', description: 'x', allergens: ['gluten'], ingredients: { create: { ingredientId: crust } } } })
  await r.prisma.product.create({ data: { id: cola, slug: 'cola', name: 'Cola', description: 'x', kind: 'DRINK', allergens: [] } })
})
afterAll(() => r.app.close())

const head = (who: string): Head => heads[who] ?? {}
const get = <T>(who: string, path: string) => r.ask<T>('GET', path, undefined, head(who))
const post = <T = StaffOrder>(who: string | Head, path: string, body?: object) => r.ask<T>('POST', path, body, { ...(typeof who === 'string' ? head(who) : who), 'idempotency-key': randomUUID() })
const line = (productId: string, position: number, more: object = {}) => ({ id: newId(), productId, productName: productId === cola ? 'Cola' : 'Margherita', productNameAr: productId === cola ? 'كولا' : 'مارغريتا', variantName: 'Medium', allergens: [], isHalal: true, containsHaram: [], removedNames: [], removedNamesAr: [], basePriceMinor: 825n, unitPriceMinor: 825n, quantity: 1, lineTotalMinor: 825n, position, ...more })
/** A pizza and a cola. */
async function placed(more: object = {}, branch = r.A) {
  const items = [line(pizza, 0), line(cola, 1)], id = await order(r, branch, { status: 'PENDING', items: { create: items }, history: { create: { id: newId(), toStatus: 'PENDING', actorType: 'CUSTOMER' } }, ...more })
  return { id, pizza: items[0]?.id ?? '', cola: items[1]?.id ?? '' }
}
async function guest() {
  const { id: userId } = await r.customer(), session = newId()
  await r.prisma.session.create({ data: { id: session, userId, refreshTokenHash: randomUUID().replaceAll('-', '').repeat(2), expiresAt: new Date(Date.now() + 9e6) } })
  return { userId, session, headers: { authorization: `Bearer ${makeAccess(r.keys, userId, session)}` } }
}
const paidBy = (method: 'WHISH' | 'CASH_ON_PICKUP' = 'WHISH', capturedAt = new Date()) => ({ paymentMethod: method, payments: { create: { id: newId(), method, provider: method === 'WHISH' ? 'pretend' : 'cash', providerReference: method === 'WHISH' ? randomUUID() : null, status: 'CAPTURED', amountMinor: 1_650n, currency: 'USD', capturedAt } } })
const toDelivery = { fulfilment: 'DELIVERY', paymentMethod: 'CASH_ON_DELIVERY', deliveryAddress: { street: 'Olive Street' } }
const look = (id: string) => r.prisma.order.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { position: 'asc' } }, history: { orderBy: { id: 'asc' } }, payments: { include: { refunds: true } }, delivery: true } })
const ago = (minutes: number) => new Date(Date.now() - minutes * MIN)
const table = async (number: string) => { const id = newId(); await r.prisma.tableSession.create({ data: { id, joinCode: '1234', approvedAt: new Date(), table: { create: { id: newId(), branchId: r.A, number, qrToken: newToken(), seats: 4 } } } }); return { fulfilment: 'DINE_IN', paymentMethod: null, tableSessionId: id, roundNumber: 1 } }

describe('the order desk', () => {
  it('accepts an order, promises a time, and every change is written down', async () => {
    const { id } = await placed({ ...toDelivery, estimatedReadyAt: ago(-15), estimatedDeliveryAt: ago(-35), delivery: { create: { id: newId() } } })
    const a = await post('cashier', `/staff/orders/${id}/accept`, { prepMinutes: 40 })
    expect([a.status, a.json.order.status, a.json.version, a.json.order.tracking.stage]).toEqual([200, 'CONFIRMED', 2, 'QUEUED'])
    // 40 minutes in the kitchen, and the 20 minutes on the way stay.
    expect(Math.round((Date.parse(a.json.order.tracking.etaAt ?? '') - Date.now()) / MIN)).toBe(60)
    expect(a.json.history.map((h) => [h.toStatus, h.actor])).toEqual([['PENDING', 'Customer'], ['CONFIRMED', expect.stringMatching(/^Test/)]])
    expect(await r.prisma.auditLog.count({ where: { entityId: id, action: 'order.status', actorType: 'STAFF' } })).toBe(1)
    expect((await post('cashier', `/staff/orders/${id}/accept`, { prepMinutes: 10 })).code).toBe('ORDER_STATE_INVALID')
  })
  it('two people at the same moment: one of them decides', async () => {
    const { id } = await placed(), all = await Promise.all([post('cashier', `/staff/orders/${id}/accept`, { prepMinutes: 10 }), post('manager', `/staff/orders/${id}/reject`, { reason: 'Oven is broken' }), post('owner', `/staff/orders/${id}/accept`, { prepMinutes: 20 })])
    expect(all.map((x) => x.status).sort()).toEqual([200, 409, 409])
    expect((await look(id)).history).toHaveLength(2)
  })
  it('does not accept what is not paid yet', async () => {
    const { id } = await placed({ paymentMethod: 'WHISH' })
    expect((await post('cashier', `/staff/orders/${id}/accept`, { prepMinutes: 10 })).code).toBe('ORDER_STATE_INVALID')
    expect((await look(id)).estimatedReadyAt).toBeNull()
  })
  it('rejecting sends the money back by itself and tells the guest why', async () => {
    const { id } = await placed(paidBy())
    const a = await post('cashier', `/staff/orders/${id}/reject`, { reason: '  Oven is broken ' })
    expect([a.status, a.json.order.rejectReason]).toEqual([200, 'Oven is broken'])
    expect((await look(id)).payments[0]?.refunds.map((x) => x.amountMinor)).toEqual([1_650n])
    expect((await post('cashier', `/staff/orders/${(await placed()).id}/reject`, { reason: '   ' })).code).toBe('VALIDATION_FAILED')
  })
  it('an accepted order can still be cancelled, also from the oven, and then shows no stage', async () => {
    const { id, pizza: item } = await placed()
    await post('cashier', `/staff/orders/${id}/accept`, { prepMinutes: 10 })
    await post('chef', `/staff/kitchen/items/${item}/stage`, { stage: 'OVEN' })
    const done = await post('manager', `/staff/orders/${id}/cancel`, { reason: 'Oven is broken' })
    expect([done.status, done.json.order.status, done.json.order.tracking]).toEqual([200, 'CANCELLED', { stage: null, stageStartedAt: null, stageExpectedSec: null, etaAt: null, rider: null, handoverCode: null }])
  })
  it('cancelling closes cash that nobody paid, and needs its own permission', async () => {
    const open = { payments: { create: { id: newId(), method: 'CASH_ON_PICKUP', provider: 'cash', amountMinor: 1_650n, currency: 'USD' } } }, { id } = await placed({ status: 'CONFIRMED', ...open })
    expect((await post('cashier', `/staff/orders/${id}/cancel`, { reason: 'x' })).code).toBe('FORBIDDEN')
    expect((await post('manager', `/staff/orders/${id}/cancel`, { reason: 'Guest called' })).status).toBe(200)
    const o = await look(id)
    expect([o.status, o.payments[0]?.status, o.payments[0]?.refunds.length]).toEqual(['CANCELLED', 'CANCELLED', 0])
  })
  it('another branch looks as if it had no orders', async () => {
    const { id, pizza: item } = await placed({ status: 'CONFIRMED' })
    for (const a of [await get('elsewhere', `/staff/orders/${id}`), await post('elsewhere', `/staff/orders/${id}/cancel`, { reason: 'x' }), await post('elsewhere', `/staff/orders/${id}/status`, { to: 'PREPARING', version: 1 }), await post('elsewhere', `/staff/kitchen/items/${item}/stage`, { stage: 'OVEN' }), await get('elsewhere', `/staff/orders?branchId=${r.A}`), await get('elsewhere', `/staff/kitchen/queue?branchId=${r.A}`)]) expect(a.code).toBe('NOT_FOUND')
    expect((await look(id)).status).toBe('CONFIRMED')
  })
  it('by hand: only with the version that was seen, never around the refund, and the dishes follow', async () => {
    const { id } = await placed({ ...toDelivery, status: 'CONFIRMED', delivery: { create: { id: newId() } } }), step = (to: string, version: number) => post('manager', `/staff/orders/${id}/status`, { to, version })
    expect((await step('PREPARING', 7)).code).toBe('VERSION_CONFLICT')
    for (const to of ['CANCELLED', 'REJECTED', 'REFUNDED', 'CONFIRMED', 'PENDING']) expect((await step(to, 1)).code, to).toBe('ORDER_STATE_INVALID')
    expect((await step('DELIVERED', 1)).code).toBe('ORDER_STATE_INVALID')
    expect((await step('PREPARING', 1)).json.version).toBe(2)
    const ready = await step('READY', 2)
    expect([ready.json.order.items.map((i) => i.kitchenStage), ready.json.order.tracking.stage]).toEqual([['READY', 'READY'], 'READY'])
    expect((await step('OUT_FOR_DELIVERY', 3)).json.order.tracking.stage).toBeNull()
    expect((await step('DELIVERED', 4)).json.order.status).toBe('DELIVERED')
    const o = await look(id)
    expect([o.completedAt !== null, o.delivery?.status, o.delivery?.pickedUpAt !== null, o.delivery?.deliveredAt !== null]).toEqual([true, 'DELIVERED', true, true])
  })
  it('hands over a collected order only when it is paid', async () => {
    const { id } = await placed({ status: 'READY' }), other = await placed({ status: 'READY', ...paidBy('CASH_ON_PICKUP') })
    expect((await post('cashier', `/staff/orders/${id}/status`, { to: 'DELIVERED', version: 1 })).code).toBe('BILL_NOT_SETTLED')
    expect((await post('cashier', `/staff/orders/${other.id}/status`, { to: 'DELIVERED', version: 1 })).json.order.status).toBe('DELIVERED')
  })
  it('finds orders by number, name and phone, page by page; without customers.read no phone and no address', async () => {
    const mine = [] as string[]
    for (let i = 0; i < 3; i++) mine.push((await placed({ ...toDelivery, status: 'CANCELLED', contactName: 'Walid Unusual', contactPhone: '+96170009911' })).id)
    type Page = { items: StaffOrder[]; nextCursor: string | null }
    const find = async (who: string, q: string) => (await get<Page>(who, `/staff/orders?q=${encodeURIComponent(q)}`)).json.items.map((o) => o.order.id)
    const first = (await get<Page>('cashier', '/staff/orders?limit=2&status=CANCELLED&q=walid')).json, second = (await get<Page>('cashier', `/staff/orders?limit=2&status=CANCELLED&q=walid&cursor=${first.nextCursor ?? ''}`)).json
    expect([...first.items, ...second.items].map((o) => o.order.id)).toEqual(mine.toReversed())
    expect(second.nextCursor).toBeNull()
    expect([first.items[0]?.contactPhone, first.items[0]?.deliveryAddress]).toEqual(['+96170009911', { street: 'Olive Street' }])
    expect(await find('cashier', `#${first.items[0]?.order.orderNumber ?? ''}`)).toContain(mine[2])
    expect([(await find('cashier', '0009911')).length, (await find('chef', '0009911')).length]).toEqual([3, 0])
    const seen = (await get<StaffOrder>('chef', `/staff/orders/${mine[0] ?? ''}`)).json
    expect([seen.contactPhone, seen.deliveryAddress, seen.order.status]).toEqual([null, null, 'CANCELLED'])
    expect((await get<Page>('owner', '/staff/orders')).code).toBe('VALIDATION_FAILED')
    expect((await get<Page>('owner', `/staff/orders?branchId=${r.B}`)).json.items).toEqual([])
    // One question instead of five for everything that is still running.
    const running = await placed({ status: 'READY' }), states = async (rest: string) => new Set((await get<Page>('cashier', `/staff/orders?limit=100&${rest}`)).json.items.map((o) => o.order.status))
    const over = ['DELIVERED', 'PAYMENT_FAILED', 'REJECTED', 'CANCELLED', 'REFUNDED'], [on, off] = [await states('open=true'), await states('open=false')]
    expect([on.has('READY'), over.some((x) => on.has(x)), off.has('CANCELLED'), [...off].every((x) => over.includes(x)), running.id.length]).toEqual([true, false, true, true, 36])
    expect([(await states('open=true&status=CANCELLED')).size, (await get('cashier', '/staff/orders?open=maybe')).code]).toEqual([0, 'VALIDATION_FAILED'])
    expect((await get('cashier', '/staff/orders?cursor=nonsense')).code).toBe('VALIDATION_FAILED')
  })
})

describe('the kitchen', () => {
  const stage = (item: string, to: string, who = 'chef') => post<Dish>(who, `/staff/kitchen/items/${item}/stage`, { stage: to })
  it('moves a pizza through the oven and a cola straight to ready; the order follows its slowest dish', async () => {
    const p = await placed({ status: 'CONFIRMED' })
    expect((await stage(p.pizza, 'SLICE')).code).toBe('ORDER_STATE_INVALID')
    expect((await stage(p.cola, 'OVEN')).code).toBe('ORDER_STATE_INVALID')
    expect((await stage(p.cola, 'READY')).json.stage).toBe('READY')
    expect([(await look(p.id)).status, (await look(p.id)).kitchenStage]).toEqual(['PREPARING', 'QUEUED'])
    for (const to of ['OVEN', 'SLICE', 'PACK']) { expect((await stage(p.pizza, to)).status).toBe(200); expect((await look(p.id)).kitchenStage).toBe(to) }
    expect((await look(p.id)).stageExpectedSec).toBeGreaterThan(0)
    await stage(p.pizza, 'READY')
    expect((await look(p.id)).status).toBe('READY')
    // One step back within 5 minutes, and the order goes back with it.
    await stage(p.pizza, 'PACK')
    expect((await look(p.id)).status).toBe('PREPARING')
    await r.prisma.orderItem.update({ where: { id: p.pizza }, data: { stageChangedAt: ago(6) } })
    expect((await stage(p.pizza, 'SLICE')).code).toBe('ORDER_STATE_INVALID')
    expect((await look(p.id)).history.map((h) => h.toStatus)).toEqual(['PENDING', 'PREPARING', 'READY', 'PREPARING'])
  })
  it('says which steps are possible, and exactly those are', async () => {
    type Ticket = { id: string; orderId: string; productId: string; otherHalfProductId: string | null; roundNumber: number | null; orderNote: string | null; orderedAt: string; dueAt: string; nextStage: string | null; backStage: string | null; choices: { name: string; key: string | null }[] }
    const p = await placed({ ...toDelivery, status: 'CONFIRMED', deliveryNote: 'No cutlery' }), mine = async (id = p.pizza) => (await get<{ items: Ticket[] }>('chef', '/staff/kitchen/queue')).json.items.find((x) => x.id === id)
    expect(await mine()).toMatchObject({ orderId: p.id, productId: pizza, otherHalfProductId: null, roundNumber: null, orderNote: 'No cutlery', nextStage: 'OVEN', backStage: null })
    expect((await mine(p.cola))?.nextStage).toBe('READY')
    for (;;) {
      const { nextStage } = await mine() ?? {}
      if (!nextStage) break
      const moved = (await stage(p.pizza, nextStage)).json as unknown as Ticket & { stage: string }
      expect([moved.stage, moved.backStage !== null]).toEqual([nextStage, true])
    }
    // Not at a table, so nobody serves it.
    expect(await mine()).toMatchObject({ nextStage: null, backStage: 'PACK' })
    await r.prisma.orderItem.update({ where: { id: p.pizza }, data: { stageChangedAt: ago(6) } })
    expect((await mine())?.backStage).toBeNull()
    const [desk, ticket] = [await get<{ dueAt: string; note: string | null; scheduledFor: string | null; delivery: object | null }>('manager', `/staff/orders/${p.id}`), await mine()]
    expect(desk.json).toMatchObject({ dueAt: ticket?.dueAt, note: 'No cutlery', scheduledFor: null, delivery: null })
    const { id } = await r.staff('rider', r.A), trip = newId()
    await r.prisma.delivery.create({ data: { id: trip, orderId: p.id, riderUserId: id, status: 'ASSIGNED' } })
    expect((await get<{ delivery: object }>('manager', `/staff/orders/${p.id}`)).json.delivery).toMatchObject({ id: trip, status: 'ASSIGNED', riderUserId: id, riderName: expect.any(String) as string })
  })
  it('two screens at the same moment move a dish one step, not two', async () => {
    const p = await placed({ status: 'CONFIRMED' }), all = await Promise.all(Array.from({ length: 6 }, () => stage(p.pizza, 'OVEN')))
    expect(all.map((x) => x.status).sort()).toEqual([200, 409, 409, 409, 409, 409])
    expect((await look(p.id)).history).toHaveLength(2)
  })
  it('a table is served dish by dish by the waiter; the last one ends the order', async () => {
    const p = await placed({ status: 'CONFIRMED', ...await table('12') })
    expect((await get<{ items: Dish[] }>('chef', '/staff/kitchen/queue')).json.items.find((i) => i.id === p.pizza)?.tableNumber).toBe('12')
    expect((await post('waiter', `/staff/order-items/${p.pizza}/served`)).code).toBe('ORDER_STATE_INVALID')
    expect((await stage(p.pizza, 'OVEN', 'waiter')).code).toBe('FORBIDDEN')
    for (const to of ['OVEN', 'SLICE', 'PACK', 'READY']) await stage(p.pizza, to)
    await stage(p.cola, 'READY')
    expect((await post<Dish>('waiter', `/staff/order-items/${p.pizza}/served`)).json.stage).toBe('SERVED')
    expect((await look(p.id)).status).toBe('READY')
    await post('waiter', `/staff/order-items/${p.cola}/served`)
    expect((await look(p.id)).status).toBe('DELIVERED')
  })
  it('shows what is due first, hides what is for later, and leaves out what was taken off', async () => {
    const soon = await placed({ status: 'CONFIRMED', estimatedReadyAt: ago(30) }), late = await placed({ status: 'CONFIRMED', scheduledFor: ago(-120) }), near = await placed({ status: 'CONFIRMED', scheduledFor: ago(-25) }), waiting = await placed(), off = await placed({ status: 'CONFIRMED' })
    await r.prisma.orderItem.update({ where: { id: soon.pizza }, data: { removedNames: ['Basil'], removedNamesAr: ['حبق'], otherHalfProductName: 'Diavola', customizations: { create: { id: newId(), groupName: 'Toppings', optionName: 'Olives', portion: 'LEFT', priceDeltaMinor: 0n } } } })
    const boss = await r.staff('manager', r.A)
    await r.prisma.orderAdjustment.create({ data: { id: newId(), orderId: off.id, orderItemId: off.pizza, type: 'VOID', amountMinor: 825n, reason: 'x', createdByUserId: boss.id } })
    const { items } = (await get<{ items: Dish[] }>('chef', '/staff/kitchen/queue')).json, ids = items.map((i) => i.id)
    expect(items.map((i) => i.dueAt)).toEqual(items.map((i) => i.dueAt).toSorted())
    expect([soon.pizza, near.pizza, off.cola].every((i) => ids.includes(i))).toBe(true)
    expect([late.pizza, waiting.pizza, off.pizza].some((i) => ids.includes(i))).toBe(false)
    const one = items.find((i) => i.id === soon.pizza)
    expect([one?.name, one?.choices.map((c) => [c.name, c.isRemoval, c.portion])]).toEqual(['Margherita + Diavola', [['Basil', true, 'WHOLE'], ['Olives', false, 'LEFT']]])
    expect((await stage(off.pizza, 'OVEN')).code).toBe('ORDER_STATE_INVALID')
  })
})

describe('the guest', () => {
  it('reads only their own orders, in both languages, and the code only when it is needed', async () => {
    const lina = await guest(), other = await guest(), mine = await placed({ ...toDelivery, userId: lina.userId, delivery: { create: { id: newId() } } }), foreign = await placed({ userId: other.userId })
    await r.prisma.orderItem.update({ where: { id: mine.pizza }, data: { customizations: { create: { id: newId(), groupName: 'Toppings', optionName: 'Olives', optionNameAr: 'زيتون', portion: 'LEFT', intensity: 'EXTRA', quantity: 2, priceDeltaMinor: 0n } } } })
    const see = async () => (await r.ask<Order>('GET', `/orders/${mine.id}`, undefined, lina.headers)).json, first = await see()
    expect([first.canCancel, first.tracking.handoverCode, first.items[0]?.productNameAr, first.items[0]?.choices, first.items[0]?.choicesAr]).toEqual([true, null, 'مارغريتا', ['2 × Olives (extra), left half'], ['2 × زيتون (إضافي)، النصف الأيسر']])
    expect((await r.ask<{ items: Order[] }>('GET', '/orders', undefined, lina.headers)).json.items.map((o) => o.id)).toEqual([mine.id])
    for (const [method, path] of [['GET', ''], ['GET', '/receipt'], ['GET', '/events'], ['POST', '/cancel']] as const) expect((await r.ask(method, `/orders/${foreign.id}${path}`, method === 'POST' ? { reason: 'x' } : undefined, { ...lina.headers, 'idempotency-key': randomUUID() })).code, path).toBe('NOT_FOUND')
    expect((await r.ask('GET', `/orders/${mine.id}`)).status).toBe(401)
    await r.prisma.order.update({ where: { id: mine.id }, data: { status: 'OUT_FOR_DELIVERY' } })
    const code = (await see()).tracking.handoverCode
    expect(code).toMatch(/^\d{4}$/)
    // The staff never read it: they ask the guest.
    expect((await get<StaffOrder>('manager', `/staff/orders/${mine.id}`)).json.order.tracking.handoverCode).toBeNull()
  })
  it('cancels until the first dish is in the oven, and the money goes back', async () => {
    const lina = await guest(), a = await placed({ userId: lina.userId, ...paidBy() }), b = await placed({ status: 'CONFIRMED', userId: lina.userId })
    expect((await post('cashier', `/staff/orders/${a.id}/accept`, { prepMinutes: 10 })).status).toBe(200)
    const done = await post<Order>(lina.headers, `/orders/${a.id}/cancel`, { reason: 'Changed my mind' })
    expect([done.status, done.json.status, done.json.canCancel]).toEqual([200, 'CANCELLED', false])
    expect((await look(a.id)).payments[0]?.refunds).toHaveLength(1)
    await post('chef', `/staff/kitchen/items/${b.pizza}/stage`, { stage: 'OVEN' })
    expect((await post(lina.headers, `/orders/${b.id}/cancel`, { reason: 'Too late' })).code).toBe('ORDER_NOT_CANCELLABLE')
  })
  it('without an account: the token of the basket opens that one order, also its payment, and no other', async () => {
    const token = newToken(), cartId = newId(), stranger = newToken()
    for (const [id, t] of [[cartId, token], [newId(), stranger]] as const) await r.prisma.cart.create({ data: { id, guestTokenHash: sha256(t), branchId: r.A, fulfilment: 'PICKUP', status: 'CONVERTED' } })
    const payment = newId(), { id } = await placed({ cartId, paymentMethod: 'WHISH', status: 'PAYMENT_FAILED', payments: { create: { id: payment, method: 'WHISH', provider: 'pretend', status: 'FAILED', amountMinor: 1_650n, currency: 'USD' } } }), as = (t: string) => ({ 'x-guest-token': t })
    expect((await r.ask<Order>('GET', `/orders/${id}`, undefined, as(token))).json.status).toBe('PAYMENT_FAILED')
    expect((await r.ask('GET', `/payments/${payment}`, undefined, as(token))).status).toBe(200)
    for (const path of [`/orders/${id}`, `/orders/${id}/receipt`, `/orders/${id}/events`, `/payments/${payment}`]) expect((await r.ask('GET', path, undefined, as(stranger))).code, path).toBe('NOT_FOUND')
    expect((await post(as(stranger), `/orders/${id}/payments`, { paymentMethod: 'CASH_ON_PICKUP' })).code).toBe('NOT_FOUND')
    expect((await post(as(token), `/orders/${id}/payments`, { paymentMethod: 'CASH_ON_PICKUP' })).status).toBe(200)
    expect((await post(as(stranger), `/orders/${id}/cancel`, { reason: 'x' })).code).toBe('NOT_FOUND')
    expect((await post<Order>(as(token), `/orders/${id}/cancel`, { reason: 'x' })).json.status).toBe('CANCELLED')
    expect((await r.ask('GET', '/orders', undefined, as(token))).status).toBe(401)
  })
  it('a code may be used again after the order was cancelled', async () => {
    const lina = await guest(), promotionId = newId(), couponId = newId(), { id } = await placed({ userId: lina.userId })
    await r.prisma.promotion.create({ data: { id: promotionId, name: 'Test', type: 'PERCENTAGE', value: 1_000, startsAt: ago(60), coupons: { create: { id: couponId, code: 'AGAIN10', maxRedemptions: 1 } } } })
    await r.app.get(Promotions).redeem({ couponId, orderId: id, userId: lina.userId, phone: '+96100000001', discountMinor: 0n })
    await post(lina.headers, `/orders/${id}/cancel`, { reason: 'x' })
    expect((await r.prisma.coupon.findUniqueOrThrow({ where: { id: couponId } })).redeemedCount).toBe(0)
  })
  it('cancelling and the oven at the same moment: never both', async () => {
    const lina = await guest()
    for (let i = 0; i < 5; i++) {
      const p = await placed({ status: 'CONFIRMED', userId: lina.userId }), [c, k] = await Promise.all([post(lina.headers, `/orders/${p.id}/cancel`, { reason: 'x' }), post('chef', `/staff/kitchen/items/${p.pizza}/stage`, { stage: 'OVEN' })])
      expect([c.status, k.status].sort()).toEqual([200, 409])
      expect((await look(p.id)).status).toBe(c.status === 200 ? 'CANCELLED' : 'PREPARING')
    }
  })
})

describe('live', () => {
  const listen = (path: string, headers: Head) => hear(r.base + path, headers)
  it('the guest and the desk hear that an order changed, and nothing about whom', async () => {
    const lina = await guest(), p = await placed({ userId: lina.userId }), phone = await listen(`/orders/${p.id}/events`, lina.headers), desk = await listen('/staff/orders/events', head('cashier'))
    expect([phone.status, desk.status]).toEqual([200, 200])
    await post('cashier', `/staff/orders/${p.id}/accept`, { prepMinutes: 10 })
    for (const l of [phone, desk]) { await l.has(`event: order.updated`); await l.has(JSON.stringify({ orderId: p.id, status: 'CONFIRMED', version: 2 })) }
    expect(phone.text() + desk.text()).not.toContain('Lina')
    await phone.close(); await desk.close()
  })
  it('ends for somebody who lost the right or signed out', async () => {
    const who = await r.staff('cashier', r.A), lina = await guest(), p = await placed({ userId: lina.userId }), desk = await listen('/staff/orders/events', await r.cookie(who.id)), phone = await listen(`/orders/${p.id}/events`, lina.headers)
    await desk.has('here'); await phone.has('here')
    await r.prisma.userRole.deleteMany({ where: { userId: who.id } })
    await r.prisma.session.update({ where: { id: lina.session }, data: { revokedAt: new Date() } })
    await desk.over(); await phone.over()
  })
})

describe('by itself', () => {
  // The server does this every 2 seconds, so the tests only wait.
  const becomes = (id: string, status: string) => expect.poll(async () => (await look(id)).status, { timeout: 12_000, interval: 200 }).toBe(status)
  const since = (minutes: number) => ({ createdAt: ago(minutes), history: { create: { id: newId(), toStatus: 'PENDING' as const, actorType: 'CUSTOMER' as const, createdAt: ago(minutes) } } })
  it('BR-31: rejects what nobody answered and gives the money back; the time starts when it was paid', async () => {
    const cash = await placed(since(11)), young = await placed(since(8)), paid = await placed({ ...since(30), ...paidBy('WHISH', ago(11)) }), justPaid = await placed({ ...since(30), ...paidBy('WHISH', ago(1)) }), unpaid = await placed({ ...since(30), paymentMethod: 'WHISH' })
    await becomes(cash.id, 'REJECTED'); await becomes(paid.id, 'REJECTED')
    expect((await look(paid.id)).payments[0]?.refunds).toHaveLength(1)
    for (const o of [young, justPaid, unpaid]) expect((await look(o.id)).status).toBe('PENDING')
  })
  it('cancels an order that nobody tried to pay again for 15 minutes', async () => {
    const failed = (minutes: number) => placed({ paymentMethod: 'WHISH', status: 'PAYMENT_FAILED', createdAt: ago(40), history: { create: { id: newId(), toStatus: 'PAYMENT_FAILED', actorType: 'SYSTEM', createdAt: ago(minutes) } } }), old = await failed(16), fresh = await failed(12)
    await becomes(old.id, 'CANCELLED')
    expect((await look(fresh.id)).status).toBe('PAYMENT_FAILED')
  })
  it('several workers at once end an order once', async () => {
    const p = await placed({ ...since(11), ...paidBy('CASH_ON_PICKUP', ago(11)) })
    await Promise.all(Array.from({ length: 4 }, () => lateOrders(r.app.get(Desk))))
    await becomes(p.id, 'REJECTED')
    const o = await look(p.id)
    expect([o.history.filter((h) => h.toStatus === 'REJECTED').length, o.payments[0]?.refunds.length]).toEqual([1, 1])
  })
})
