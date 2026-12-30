import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { connect } from '../../prisma/db.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { newId } from '../../src/ids.ts'
import { csrfOf } from '../../src/modules/auth/identity.ts'
import { KeyRing, makeAccess, makeTicket, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { Books } from '../../src/modules/payments/books.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'
import { need } from '../rules/screens.ts'

type Headers = Record<string, string>
type Cart = { id: string; version: number; quote: Record<string, number>; guestToken?: string }
type Order = { id: string; status: string; fulfilment: string; roundNumber: number | null; tableNumber: string | null; paymentMethod: string | null; items: { productName: string; quantity: number; guestName: string | null; choices: string[]; lineTotalMinor: number }[]; totals: Record<string, number>; tracking: { etaAt: string | null } }
type Placed = { order: Order; payment?: { paymentId: string; status: string; redirectUrl?: string; qrText?: string }; trackingToken?: string; history?: { toStatus: string; actor: string }[] }

let s: Awaited<ReturnType<typeof start>>, beirut = ''
const people: Record<string, Headers> = {}, lina = { name: 'Lina Example', phone: '+961 70 123 456' }
beforeAll(async () => {
  const url = await freshDatabase('orders_place'), db = connect(url)
  await seedDemo(db)
  await db.$disconnect()
  s = await start(url)
  const q = s.db.apart, { keys } = s.app.get(KeyRing)
  beirut = (await q.branch.findFirstOrThrow({ where: { name: 'Beirut' } })).id
  await q.businessHour.deleteMany({ where: { branchId: beirut } })
  await q.businessHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ id: newId(), branchId: beirut, dayOfWeek, opensMin: 0, closesMin: 1_440 })) })
  await q.businessHourException.deleteMany()
  await q.promotion.updateMany({ data: { isActive: false } })
  for (const key of ['manager', 'cashier', 'waiter', 'chef']) {
    const userId = newId(), id = newId(), token = newToken(), { id: roleId } = await q.role.findUniqueOrThrow({ where: { key } })
    await q.user.create({ data: { id: userId, kind: 'STAFF', email: `${key}@test.example`, fullName: `Test ${key}`, roles: { create: { id: newId(), roleId, branchId: beirut } }, staffProfile: { create: { jobTitle: key, branchId: beirut } } } })
    await q.session.create({ data: { id, userId, refreshTokenHash: sha256(token), expiresAt: new Date(Date.now() + 3_600_000) } })
    people[key] = { cookie: `__Host-staff=${token}`, 'x-csrf-token': csrfOf(keys, id) }
  }
})
beforeEach(() => s.db.apart.rateLimit.deleteMany())
afterAll(() => s.app.close())

const ask = async <T = Placed>(method: string, path: string, body?: unknown, by: Headers = {}) => { const r = await s.call(method, path, body, { 'idempotency-key': randomUUID(), ...by }); return { status: r.status, code: r.json.error?.code, details: (r.json.error?.details ?? {}) as Record<string, unknown>, json: r.json as unknown as T } }
const staff = (key: string, body: object) => ask('POST', '/staff/orders', { branchId: beirut, ...body }, people[key])
async function variant(slug: string, code = 'M') { const p = await s.db.apart.product.findUniqueOrThrow({ where: { slug }, include: { variants: true } }), v = need(p.variants.find((x) => x.code === code)); return { productId: p.id, variantId: v.id, price: Number(v.priceMinor) } }
async function customer() {
  const id = newId(), session = newId()
  await s.db.apart.user.create({ data: { id, email: `${id}@example.com`, fullName: 'Lina Example' } })
  await s.db.apart.session.create({ data: { id: session, userId: id, refreshTokenHash: sha256(newToken()), expiresAt: new Date(Date.now() + 3_600_000) } })
  return { authorization: `Bearer ${makeAccess(s.app.get(KeyRing).keys, id, session)}` }
}
/** A basket with something in it. */
async function filled(by: Headers | undefined, { fulfilment = 'PICKUP', items = [{ slug: 'margherita' }] as { slug: string; quantity?: number; half?: string; choices?: object[] }[] } = {}) {
  let c = (await ask<Cart>('POST', '/carts', { branchId: beirut, fulfilment }, by)).json
  const who = by ?? { 'x-guest-token': need(c.guestToken) }
  for (const { slug, quantity = 1, half, choices = [] } of items) {
    const a = await ask<Cart>('POST', '/carts/current/items', { variantId: (await variant(slug)).variantId, quantity, choices, cartVersion: c.version, ...(half ? { otherHalfProductId: (await variant(half)).productId } : {}) }, who)
    expect(a.status, JSON.stringify(a.json)).toBe(200)
    c = a.json
  }
  return { by: who, cart: c, order: (more: object = {}, key = randomUUID()) => ask('POST', '/orders', { cartVersion: c.version, expectedTotalMinor: c.quote['totalMinor'], paymentMethod: 'CASH_ON_PICKUP', contact: lina, ...more }, { ...who, 'idempotency-key': key }) }
}
const ticket = (email = 'lina@example.com', seconds = 60) => makeTicket(s.app.get(KeyRing).keys, 'contact', seconds, { email })
const saved = (id: string) => s.db.apart.order.findUniqueOrThrow({ where: { id }, include: { items: { include: { customizations: true } }, payments: true, delivery: true, history: { orderBy: { id: 'asc' } }, cart: true, redemption: true } })
const near = { label: 'Home', line1: 'Olive Street 5', area: 'Hamra', city: 'Beirut', countryCode: 'LB' }
async function home() { const b = await s.db.apart.branch.findUniqueOrThrow({ where: { id: beirut } }); return { ...near, latitude: Number(b.latitude) + 0.002, longitude: Number(b.longitude) } }

describe('a guest orders', () => {
  it('without an account: with a confirmed address, one order for one basket, and a token to follow it', async () => {
    const b = await filled(undefined, { items: [{ slug: 'margherita', quantity: 2 }, { slug: 'diavola', half: 'funghi' }] }), key = randomUUID()
    expect((await b.order()).details).toEqual({ fields: [{ field: 'guestTicket', rule: 'required' }] })
    expect((await b.order({ guestTicket: 'made-up' })).code).toBe('CODE_INVALID')
    expect((await b.order({ guestTicket: ticket('x@example.com', -1) })).code).toBe('CODE_EXPIRED')
    const guestTicket = ticket(), done = await b.order({ guestTicket }, key), { order, trackingToken = '' } = done.json
    expect([done.status, order.status, order.totals['totalMinor']], JSON.stringify(done.json)).toEqual([201, 'PENDING', b.cart.quote['totalMinor']])
    const o = await saved(order.id)
    expect([o.contactPhone, o.contactEmail, o.userId, o.cart?.status, o.payments.map((p) => [p.method, p.status, p.amountMinor])]).toEqual(['+96170123456', 'lina@example.com', null, 'CONVERTED', [['CASH_ON_PICKUP', 'PENDING', o.totalMinor]]])
    expect(o.items.map((i) => i.otherHalfProductName !== null).toSorted()).toEqual([false, true])
    // The same button pressed twice gives the same order; the basket itself is used up.
    expect((await b.order({ guestTicket }, key)).json.order.id).toBe(order.id)
    expect((await b.order({ guestTicket })).code).toBe('CART_EMPTY')
    expect((await ask<Order>('GET', `/orders/${order.id}`, undefined, { 'x-guest-token': trackingToken })).json.id).toBe(order.id)
    // A new basket does not lose the old order.
    const next = await filled(undefined)
    expect((await ask('GET', `/orders/${order.id}`, undefined, next.by)).code).toBe('NOT_FOUND')
    expect((await ask<Cart>('POST', '/carts', { branchId: beirut, fulfilment: 'PICKUP' }, { 'x-guest-token': trackingToken })).json.guestToken).toBeTruthy()
  })
  it('AC: a total that changed is refused, with the new one, and nothing is saved', async () => {
    const b = await filled(await customer()), before = await s.db.apart.order.count(), wrong = await b.order({ expectedTotalMinor: 1 })
    expect([wrong.code, wrong.details['totalMinor'], (wrong.details['cart'] as Cart).version]).toEqual(['PRICE_CHANGED', b.cart.quote['totalMinor'], b.cart.version])
    expect(await s.db.apart.order.count()).toBe(before)
    expect((await b.order({ contact: { name: 'Lina', phone: '12' } })).details).toEqual({ fields: [{ field: 'contact.phone', rule: 'phone' }] })
    expect((await b.order({ cartVersion: 1 })).code).toBe('CART_VERSION_CONFLICT')
    expect((await b.order()).status).toBe(201)
  })
  it('two phones of one customer at the same moment make one order', async () => {
    const b = await filled(await customer()), all = await Promise.all(Array.from({ length: 5 }, () => b.order()))
    expect(all.filter((x) => x.status === 201)).toHaveLength(1)
    expect(all.map((x) => x.status)).not.toContain(500)
  })
  it('a delivery goes to an address that the branch reaches, with a sensible way to pay', async () => {
    const b = await filled(await customer(), { fulfilment: 'DELIVERY', items: [{ slug: 'margherita', quantity: 3 }] }), address = await home(), cod = { paymentMethod: 'CASH_ON_DELIVERY', address, deliveryNote: 'Second floor' }
    expect((await b.order({ paymentMethod: 'CASH_ON_DELIVERY' })).details).toEqual({ fields: [{ field: 'address', rule: 'required' }] })
    expect((await b.order({ ...cod, address: { ...address, latitude: 48.8 } })).code).toBe('OUT_OF_ZONE')
    expect((await b.order({ ...cod, paymentMethod: 'WHISH_QR' })).details).toEqual({ fields: [{ field: 'paymentMethod', rule: 'fulfilment' }] })
    const total = Number((await b.order({ ...cod, expectedTotalMinor: 1 })).details['totalMinor']), old = await s.db.apart.branch.findUniqueOrThrow({ where: { id: beirut } })
    await s.db.apart.branch.update({ where: { id: beirut }, data: { codLimitMinor: 100n } })
    expect((await b.order({ ...cod, expectedTotalMinor: total })).details).toEqual({ fields: [{ field: 'paymentMethod', rule: 'cashLimit' }] })
    await s.db.apart.branch.update({ where: { id: beirut }, data: { codLimitMinor: old.codLimitMinor } })
    const done = await b.order({ ...cod, expectedTotalMinor: total }), o = await saved(done.json.order.id)
    expect([done.status, o.deliveryNote, (o.deliveryAddress as { line1: string }).line1, o.delivery?.status, o.deliveryFeeMinor > 0n || total === Number(o.subtotalMinor)]).toEqual([201, 'Second floor', 'Olive Street 5', 'UNASSIGNED', true])
    expect(o.estimatedDeliveryAt?.getTime() ?? 0).toBeGreaterThan(o.estimatedReadyAt?.getTime() ?? Infinity)
  })
  it('BR-35: a phone with refused deliveries pays online', async () => {
    const phone = '+96170999111', address = await home(), one = async () => { const b = await filled(await customer(), { fulfilment: 'DELIVERY', items: [{ slug: 'margherita', quantity: 3 }] }), ask = (more: object) => b.order({ address, contact: { name: 'Karim', phone }, ...more }), total = Number((await ask({ paymentMethod: 'WHISH', expectedTotalMinor: 1 })).details['totalMinor']); return (paymentMethod: string) => ask({ paymentMethod, expectedTotalMinor: total }) }
    for (let i = 0; i < 2; i++) { const { json } = await (await one())('CASH_ON_DELIVERY'); await s.db.apart.delivery.update({ where: { orderId: json.order.id }, data: { status: 'FAILED', failureReason: 'Nobody there' } }) }
    const third = await one()
    expect((await third('CASH_ON_DELIVERY')).details).toEqual({ fields: [{ field: 'paymentMethod', rule: 'onlineOnly' }] })
    const paid = await third('WHISH')
    expect([paid.status, paid.json.order.status, paid.json.payment?.status, paid.json.payment?.redirectUrl?.includes('/pay/')]).toEqual([201, 'PENDING', 'PENDING', true])
  })
  it('a closed branch takes orders only for a time that it offers', async () => {
    const b = await filled(await customer()), later = new Date(Math.ceil((Date.now() + 7_200_000) / 900_000) * 900_000).toISOString()
    await s.db.apart.branch.update({ where: { id: beirut }, data: { isPaused: true } })
    expect((await b.order()).code).toBe('BRANCH_CLOSED')
    for (const at of [new Date(Date.now() + 7_333_000).toISOString(), new Date(Date.now() - 900_000).toISOString()]) expect((await b.order({ scheduledFor: at })).details).toEqual({ fields: [{ field: 'scheduledFor', rule: 'notOffered' }] })
    const done = await b.order({ scheduledFor: later })
    await s.db.apart.branch.update({ where: { id: beirut }, data: { isPaused: false } })
    expect([done.status, done.json.order.tracking.etaAt]).toEqual([201, later])
  })
  it('the last use of a code goes to one of them, and a code can make an order free', async () => {
    const q = s.db.apart, promotionId = newId(), wants = await Promise.all([1, 2, 3].map(async () => filled(await customer())))
    await q.promotion.create({ data: { id: promotionId, name: 'All of it', type: 'PERCENTAGE', value: 10_000, startsAt: new Date(Date.now() - 1e7), coupons: { create: { id: newId(), code: 'FREE100', maxRedemptions: 1 } } } })
    const with_ = await Promise.all(wants.map(async (b) => (await ask<Cart>('PUT', '/carts/current/coupon', { code: 'FREE100' }, b.by)).json))
    expect(with_.map((c) => c.quote['totalMinor'])).toEqual([0, 0, 0])
    const all = await Promise.all(wants.map((b, i) => b.order({ cartVersion: with_[i]?.version, expectedTotalMinor: 0 }))), good = need(all.find((x) => x.status === 201))
    expect(all.map((x) => x.code ?? 'ok').toSorted()).toEqual(['COUPON_INVALID', 'COUPON_INVALID', 'ok'])
    const o = await saved(good.json.order.id)
    expect([o.couponCode, o.promotionId, o.payments, o.redemption?.discountMinor]).toEqual(['FREE100', promotionId, [], o.subtotalMinor])
    await q.promotion.update({ where: { id: promotionId }, data: { isActive: false } })
  })
})

describe('BR-51: counted stock', () => {
  const left = async (slug: string) => (await s.db.apart.branchProductAvailability.findUnique({ where: { branchId_productId: { branchId: beirut, productId: (await variant(slug)).productId } } }))?.stockCount
  const count = async (slug: string, stockCount: number | null) => { const { productId } = await variant(slug), where = { branchId_productId: { branchId: beirut, productId } }; await s.db.apart.branchProductAvailability.upsert({ where, create: { branchId: beirut, productId, stockCount }, update: { stockCount } }) }
  it('three left and eight want one: three get it, and a cancelled one comes back', async () => {
    const wants = await Promise.all(Array.from({ length: 8 }, async () => { const by = await customer(); return { by, b: await filled(by, { items: [{ slug: 'musakhan' }] }) } }))
    await count('musakhan', 3)
    const all = await Promise.all(wants.map(({ b }) => b.order())), good = all.flatMap((x, i) => (x.status === 201 ? [{ id: x.json.order.id, by: wants[i]?.by }] : []))
    expect([good.length, await left('musakhan')]).toEqual([3, 0])
    expect(new Set(all.filter((x) => x.status !== 201).map((x) => x.code))).toEqual(new Set(['ITEM_UNAVAILABLE']))
    expect((await ask('POST', `/orders/${good[0]?.id ?? ''}/cancel`, { reason: 'x' }, good[0]?.by)).status).toBe(200)
    expect(await left('musakhan')).toBe(1)
    // Both moments reach the screens: gone, and there again.
    expect((await s.db.apart.outboxEvent.findMany({ where: { type: 'menu.availability', aggregateId: (await variant('musakhan')).productId }, orderBy: { id: 'asc' } })).map((e) => (e.payload as { data: { isAvailable: boolean } }).data.isAvailable)).toEqual([false, true])
    await count('musakhan', null)
  })
  it('a half and half takes one of each, and what the kitchen has started does not come back', async () => {
    await count('diavola', 5); await count('funghi', 5)
    const { json } = await staff('cashier', { fulfilment: 'PICKUP', items: [{ variantId: (await variant('diavola')).variantId, quantity: 2, choices: [], otherHalfProductId: (await variant('funghi')).productId }] })
    expect([await left('diavola'), await left('funghi')]).toEqual([3, 3])
    const item = need((await saved(json.order.id)).items[0]).id
    expect((await ask('POST', `/staff/kitchen/items/${item}/stage`, { stage: 'OVEN' }, people['chef'])).status).toBe(200)
    expect((await ask('POST', `/staff/orders/${json.order.id}/cancel`, { reason: 'Oven is broken' }, people['manager'])).status).toBe(200)
    expect([await left('diavola'), await left('funghi')]).toEqual([3, 3])
    await count('diavola', null); await count('funghi', null)
  })
})

describe('the staff types an order', () => {
  const pizza = async (more: object = {}) => ({ variantId: (await variant('margherita')).variantId, quantity: 1, choices: [], ...more })
  it('at the till: the kitchen starts at once, with the prices of the menu', async () => {
    const done = await staff('cashier', { fulfilment: 'PICKUP', items: [await pizza({ quantity: 2, note: ' well done ' })] }), { price } = await variant('margherita'), o = await saved(done.json.order.id)
    expect([done.status, done.json.order.status, done.json.order.totals['subtotalMinor'], done.json.order.paymentMethod]).toEqual([201, 'CONFIRMED', price * 2, 'CASH_ON_PICKUP'])
    expect([o.source, o.items[0]?.note, o.history.map((h) => [h.toStatus, h.actorType])]).toEqual(['CASHIER', 'well done', [['PENDING', 'STAFF'], ['CONFIRMED', 'SYSTEM']]])
    expect((await ask<{ items: { orderNumber: string }[] }>('GET', '/staff/kitchen/queue', undefined, people['chef'])).json.items.some((i) => i.orderNumber === String(o.orderNumber))).toBe(true)
  })
  it('money first: with the own QR code it waits until somebody confirms the payment', async () => {
    await s.db.apart.setting.update({ where: { key: 'payments.whishQrText' }, data: { value: 'pay-here' } })
    const done = await staff('cashier', { fulfilment: 'PICKUP', paymentMethod: 'WHISH_QR', items: [await pizza()] }), payment = need((await saved(done.json.order.id)).payments[0])
    expect(done.json.order.status).toBe('PENDING')
    expect((await ask('POST', `/staff/payments/${payment.id}/confirm`, undefined, people['cashier'])).status).toBe(200)
    expect((await saved(done.json.order.id)).status).toBe('CONFIRMED')
  })
  it('for a table: rounds get their own numbers, dishes their guest, and nothing is paid yet', async () => {
    const q = s.db.apart, table = await q.diningTable.findFirstOrThrow({ where: { branchId: beirut, sessions: { none: { status: 'OPEN' } } } }), sessionId = newId(), guestId = newId()
    await q.tableSession.create({ data: { id: sessionId, tableId: table.id, joinCode: '1234', guests: { create: { id: guestId, displayName: 'Nour', colorIndex: 0, tokenHash: sha256(newToken()) } } } })
    const round = async (more: object = {}) => staff('waiter', { fulfilment: 'DINE_IN', tableSessionId: sessionId, items: [await pizza({ guestId })], ...more })
    const all = await Promise.all([round(), round(), round()])
    expect(all.map((x) => x.json.order.roundNumber).toSorted()).toEqual([1, 2, 3])
    const { order } = need(all[0]).json, o = await saved(order.id)
    expect([order.status, order.tableNumber, order.items[0]?.guestName, order.paymentMethod, o.payments, (await q.tableSession.findUniqueOrThrow({ where: { id: sessionId } })).approvedAt !== null]).toEqual(['CONFIRMED', table.number, 'Nour', null, [], true])
    expect((await round({ items: [await pizza({ guestId: newId() })] })).details).toEqual({ fields: [{ field: 'items.0.guestId', rule: 'unknown' }] })
    expect((await round({ paymentMethod: 'WHISH' })).code).toBe('VALIDATION_FAILED')
    await q.tableSession.update({ where: { id: sessionId }, data: { status: 'CLOSED', closedAt: new Date() } })
    expect((await round()).code).toBe('SESSION_CLOSED')
  })
  it('only who may, only in their own branch, and a delivery needs to know where and to whom', async () => {
    const other = (await s.db.apart.branch.findFirstOrThrow({ where: { id: { not: beirut } } })).id, items = [await pizza({ quantity: 3 })]
    expect((await staff('chef', { fulfilment: 'PICKUP', items })).code).toBe('FORBIDDEN')
    expect((await staff('cashier', { branchId: other, fulfilment: 'PICKUP', items })).code).toBe('NOT_FOUND')
    expect((await staff('cashier', { fulfilment: 'DELIVERY', items, contact: lina })).details).toEqual({ fields: [{ field: 'address', rule: 'required' }] })
    expect((await staff('cashier', { fulfilment: 'DELIVERY', items, contact: lina, address: { ...await home(), latitude: 48.8 } })).code).toBe('OUT_OF_ZONE')
    const done = await staff('cashier', { fulfilment: 'DELIVERY', items, contact: lina, address: await home() })
    expect([done.status, done.json.order.status, done.json.order.paymentMethod]).toEqual([201, 'CONFIRMED', 'CASH_ON_DELIVERY'])
  })
})

describe('the same again', () => {
  type Line = { name: string; variantId: string; quantity: number; note: string | null; removed: string[]; choices: { optionId: string; portion: string; quantity: number }[]; unitPriceMinor: number; otherHalfProductId: string | null }
  type Result = { cart: Cart & { items: Line[]; branchId: string; fulfilment: string }; skipped: { name: string; reason: string }[] }
  const again = (id: string, by: Headers) => ask<Result>('POST', `/orders/${id}/reorder`, undefined, by)
  /** A margherita without one thing and with another, and a half and half. */
  async function first() {
    const by = await customer(), q = s.db.apart, m = await variant('margherita'), row = await q.product.findUniqueOrThrow({ where: { id: m.productId }, include: { ingredients: { where: { isRemovable: true }, include: { ingredient: true } } } })
    const out = need(row.ingredients[0]).ingredient, option = await q.customizationOption.findFirstOrThrow({ where: { ingredient: { key: 'black-olives' } } }), c = (await ask<Cart>('POST', '/carts', { branchId: beirut, fulfilment: 'PICKUP' }, by)).json
    const one = await ask<Cart>('POST', '/carts/current/items', { variantId: m.variantId, quantity: 2, choices: [{ optionId: option.id, portion: 'LEFT' }], removedIngredientIds: [out.id], note: 'Well done', cartVersion: c.version }, by)
    expect(one.status, JSON.stringify(one.json)).toBe(200)
    const two = await ask<Cart>('POST', '/carts/current/items', { variantId: (await variant('diavola')).variantId, quantity: 1, choices: [], otherHalfProductId: (await variant('funghi')).productId, cartVersion: one.json.version }, by)
    const done = await ask('POST', '/orders', { cartVersion: two.json.version, expectedTotalMinor: two.json.quote['totalMinor'], paymentMethod: 'CASH_ON_PICKUP', contact: lina }, by)
    expect(done.status, JSON.stringify(done.json)).toBe(201)
    return { by, id: done.json.order.id, out, option, m }
  }
  it('fills the basket with every wish, at the prices of today, and keeps what is in it', async () => {
    const { by, id, out, option, m } = await first(), old = await saved(id)
    await s.db.apart.productVariant.update({ where: { id: m.variantId }, data: { priceMinor: { increment: 100n } } })
    const { status, json: { cart, skipped } } = await again(id, by), [a, b] = cart.items
    expect([status, skipped, cart.items.length, cart.branchId, cart.fulfilment]).toEqual([200, [], 2, beirut, 'PICKUP'])
    expect(a).toMatchObject({ quantity: 2, note: 'Well done', removed: [out.name], choices: [{ optionId: option.id, portion: 'LEFT', quantity: 1 }], unitPriceMinor: Number(old.items.find((i) => i.quantity === 2)?.unitPriceMinor) + 100 })
    expect(b?.otherHalfProductId).toBe((await variant('funghi')).productId)
    // Once more: the same lines add up.
    expect((await again(id, by)).json.cart.items.map((i) => i.quantity)).toEqual([4, 2])
    await s.db.apart.productVariant.update({ where: { id: m.variantId }, data: { priceMinor: { decrement: 100n } } })
  })
  it('says what is not there today and what no longer exists like this, and never adds what somebody left out', async () => {
    const { by, id, out } = await first(), diavola = await variant('diavola')
    await s.db.apart.product.update({ where: { id: diavola.productId }, data: { isActive: false } })
    await s.db.apart.ingredient.update({ where: { id: out.id }, data: { name: 'Something new' } })
    const none = await again(id, by)
    expect(none.json.cart.items).toEqual([])
    expect(none.json.skipped.map((x) => x.reason)).toEqual(['changed', 'unavailable'])
    await s.db.apart.product.update({ where: { id: diavola.productId }, data: { isActive: true } })
    await s.db.apart.ingredient.update({ where: { id: out.id }, data: { name: out.name } })
    await s.db.apart.branchProductAvailability.upsert({ where: { branchId_productId: { branchId: beirut, productId: diavola.productId } }, create: { branchId: beirut, productId: diavola.productId, isAvailable: false }, update: { isAvailable: false } })
    const some = await again(id, by)
    expect([some.json.cart.items.length, some.json.skipped]).toEqual([1, [{ name: expect.stringContaining(' + ') as string, nameAr: expect.stringContaining(' + ') as string, reason: 'unavailable' }]])
    await s.db.apart.branchProductAvailability.update({ where: { branchId_productId: { branchId: beirut, productId: diavola.productId } }, data: { isAvailable: true } })
  })
  it('only of their own order', async () => {
    const { id } = await first()
    expect([(await again(id, await customer())).code, (await again(id, {})).code]).toEqual(['NOT_FOUND', 'UNAUTHENTICATED'])
  })
})

describe('after ordering', () => {
  const adjust = (id: string, body: object, by = 'manager') => ask<Placed & { payments: { id: string }[] }>('POST', `/staff/orders/${id}/adjustments`, { reason: 'Burnt', ...body }, people[by])
  const typed = async (slugs: string[], more: object = {}) => { const o = await staff('cashier', { fulfilment: 'PICKUP', items: await Promise.all(slugs.map(async (slug) => ({ variantId: (await variant(slug)).variantId, quantity: 1, choices: [] }))), contact: lina, ...more }); expect(o.status, JSON.stringify(o.json)).toBe(201); return saved(o.json.order.id) }
  const dish = (o: Awaited<ReturnType<typeof saved>>, name: string) => need(o.items.find((i) => i.productName.startsWith(name))).id
  const owed = async (id: string) => { const { totals } = (await ask<Placed>('GET', `/staff/orders/${id}`, undefined, people['manager'])).json.order; return [totals['totalMinor'], totals['adjustmentsMinor']] }
  const ledger = (id: string) => s.db.apart.orderAdjustment.findMany({ where: { orderId: id }, orderBy: { id: 'asc' } })

  it('a dish taken off: the rest costs what it would have cost alone, at the terms of that day', async () => {
    const alone = (await typed(['margherita'])).totalMinor, q = s.db.apart, [m, d] = [await variant('margherita'), await variant('diavola')], offer = newId(), restaurant = await q.restaurant.findFirstOrThrow()
    await q.promotion.create({ data: { id: offer, name: 'Two', type: 'PERCENTAGE', value: 1_000n, minSubtotalMinor: BigInt(m.price + d.price), isAutomatic: true, startsAt: new Date(0) } })
    const o = await typed(['margherita', 'diavola'])
    expect(o.discountMinor).toBe(BigInt(Math.round((m.price + d.price) / 10)))
    // Nothing of today counts any more: not the offer, not the tax.
    await q.promotion.update({ where: { id: offer }, data: { value: 9_000n, minSubtotalMinor: 0n } })
    await q.restaurant.update({ where: { id: restaurant.id }, data: { taxRateBps: 5_000, pricesIncludeTax: false } })
    const done = await adjust(o.id, { type: 'VOID', orderItemId: dish(o, 'Diavola') })
    await q.restaurant.update({ where: { id: restaurant.id }, data: { taxRateBps: restaurant.taxRateBps, pricesIncludeTax: restaurant.pricesIncludeTax } })
    await q.promotion.delete({ where: { id: offer } }).catch(() => q.promotion.update({ where: { id: offer }, data: { isActive: false } }))
    expect([done.status, done.json.order.items.length, done.json.order.totals['totalMinor']], JSON.stringify(done.json)).toEqual([201, 1, Number(alone)])
    expect(done.json.order.totals['taxIncludedMinor']).toBe(Math.round(Number(alone) * 11 / 111))
    const after = await saved(o.id)
    expect([after.totalMinor, after.subtotalMinor, after.payments[0]?.amountMinor, await owed(o.id)]).toEqual([o.totalMinor, o.subtotalMinor, alone, [Number(alone), Number(o.totalMinor - alone)]])
  })
  it('only by who may, never at a price that a screen sends, and once', async () => {
    const o = await typed(['margherita', 'diavola']), id = dish(o, 'Margherita')
    expect((await adjust(o.id, { type: 'VOID', orderItemId: id }, 'cashier')).code).toBe('FORBIDDEN')
    const rules = await Promise.all([{ type: 'VOID', orderItemId: id, amountMinor: 1 }, { type: 'COMP' }, { type: 'DISCOUNT' }, { type: 'DISCOUNT', amountMinor: Number(o.totalMinor) + 1 }].map(async (b) => (await adjust(o.id, b)).details))
    expect(rules).toEqual([['amountMinor', 'calculated'], ['orderItemId', 'required'], ['amountMinor', 'required'], ['amountMinor', 'max']].map(([field, rule]) => ({ fields: [{ field, rule }] })))
    expect((await adjust(o.id, { type: 'VOID', orderItemId: newId() })).code).toBe('NOT_FOUND')
    const all = await Promise.all([1, 2, 3].map(() => adjust(o.id, { type: 'VOID', orderItemId: id })))
    expect(all.map((x) => x.status).sort()).toEqual([201, 409, 409])
    expect((await ledger(o.id)).length).toBe(1)
  })
  it('a gift is still made and costs nothing; a discount by hand stays when a dish goes', async () => {
    const o = await typed(['margherita', 'diavola']), rest = (await typed(['margherita'])).totalMinor, id = dish(o, 'Diavola')
    expect((await adjust(o.id, { type: 'DISCOUNT', amountMinor: 100 })).json.order.totals['totalMinor']).toBe(Number(o.totalMinor) - 100)
    const gift = await adjust(o.id, { type: 'COMP', orderItemId: id })
    expect([gift.json.order.items.length, gift.json.order.totals['totalMinor']]).toEqual([2, Number(rest) - 100])
    const queue = await ask<{ items: { id: string }[] }>('GET', '/staff/kitchen/queue', undefined, people['chef'])
    expect(queue.json.items.some((i) => i.id === id)).toBe(true)
    expect((await adjust(o.id, { type: 'COMP', orderItemId: id })).code).toBe('ORDER_STATE_INVALID')
    // Then it was not wanted at all: off the ticket, and it was free already.
    expect((await adjust(o.id, { type: 'VOID', orderItemId: id })).json.order.totals['totalMinor']).toBe(Number(rest) - 100)
    expect((await ledger(o.id)).map((a) => [a.type, a.amountMinor > 0n])).toEqual([['DISCOUNT', true], ['COMP', true], ['VOID', false]])
  })
  it('without its last dish an order is over; counted dishes can be sold again', async () => {
    const { productId } = await variant('margherita'), where = { branchId_productId: { branchId: beirut, productId } }, left = async () => (await s.db.apart.branchProductAvailability.findUnique({ where }))?.stockCount
    await s.db.apart.branchProductAvailability.upsert({ where, create: { branchId: beirut, productId, stockCount: 5 }, update: { stockCount: 5, isAvailable: true } })
    const o = await typed(['margherita', 'diavola'])
    expect(await left()).toBe(4)
    await adjust(o.id, { type: 'VOID', orderItemId: dish(o, 'Margherita') })
    expect(await left()).toBe(5)
    const end = await adjust(o.id, { type: 'VOID', orderItemId: dish(o, 'Diavola') }), after = await saved(o.id)
    expect([end.json.order.status, after.history.at(-1)?.reason, after.payments[0]?.status, await left()]).toEqual(['CANCELLED', 'Burnt', 'CANCELLED', 5])
    expect((await adjust(o.id, { type: 'DISCOUNT', amountMinor: 1 })).code).toBe('ORDER_STATE_INVALID')
    await s.db.apart.branchProductAvailability.update({ where, data: { stockCount: null } })
  })
  it('what was paid too much waits for a second person; the till takes the new amount', async () => {
    await ask('POST', '/staff/cash-shifts', { branchId: beirut, openingFloat: { USD: '20000', LBP: '0' } }, people['cashier'])
    const pay = (orderId: string, amountMinor: number) => ask<{ payment: { amountMinor: number }; change: object[] }>('POST', '/staff/payments/cash', { orderId, tendered: [{ currency: 'USD', amountMinor }] }, people['cashier'])
    const o = await typed(['margherita', 'diavola']), rest = (await typed(['margherita'])).totalMinor
    expect((await pay(o.id, Number(o.totalMinor))).status).toBe(200)
    await adjust(o.id, { type: 'VOID', orderItemId: dish(o, 'Diavola') })
    const [refund, ...more] = await s.db.apart.refund.findMany({ where: { payment: { orderId: o.id } } })
    expect([refund?.status, refund?.amountMinor, refund?.reason, more]).toEqual(['REQUESTED', o.totalMinor - rest, 'Burnt', []])
    expect((await ask('POST', `/staff/refunds/${refund?.id ?? ''}/approve`, undefined, people['manager'])).code).toBe('SAME_PERSON')
    // A second correction asks only for what is new.
    await adjust(o.id, { type: 'DISCOUNT', amountMinor: 50 })
    expect((await s.db.apart.refund.findMany({ where: { payment: { orderId: o.id } }, orderBy: { id: 'asc' } })).map((x) => x.amountMinor)).toEqual([o.totalMinor - rest, 50n])
    const later = await typed(['margherita', 'diavola'])
    await adjust(later.id, { type: 'COMP', orderItemId: dish(later, 'Diavola') })
    expect((await pay(later.id, Number(rest))).json).toMatchObject({ payment: { amountMinor: Number(rest) }, change: [] })
  })
  it('not while the guest pays the old amount on the phone', async () => {
    const b = await filled(await customer()), { order } = (await b.order({ paymentMethod: 'WHISH' })).json
    expect((await adjust(order.id, { type: 'DISCOUNT', amountMinor: 1 })).code).toBe('SHARE_LOCKED')
    expect(await ledger(order.id)).toEqual([])
  })
  it('money of the old price that comes late: the difference goes back', async () => {
    const by = await customer(), b = await filled(by), { order } = (await b.order({ paymentMethod: 'WHISH' })).json, old = need((await saved(order.id)).payments[0]), books = s.app.get(Books)
    await s.db.apart.payment.update({ where: { id: old.id }, data: { providerReference: old.id, status: 'REQUIRES_ACTION' } })
    await books.settle(old.id, { status: 'FAILED' })
    // Until it is paid another way there is nothing to correct.
    expect((await adjust(order.id, { type: 'DISCOUNT', amountMinor: 500 })).code).toBe('ORDER_STATE_INVALID')
    expect((await ask('POST', `/orders/${order.id}/payments`, { paymentMethod: 'CASH_ON_PICKUP' }, by)).status).toBeLessThan(300)
    expect((await adjust(order.id, { type: 'DISCOUNT', amountMinor: 500 })).status).toBe(201)
    expect(await books.settle(old.id, { status: 'CAPTURED', amountMinor: old.amountMinor, currency: old.currency })).toBe('CAPTURE')
    expect((await s.db.apart.refund.findMany({ where: { payment: { orderId: order.id } } })).map((r) => [r.status, r.amountMinor, r.requestedByUserId])).toEqual([['REQUESTED', 500n, null]])
  })
})
