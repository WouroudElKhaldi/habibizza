import { Client } from 'pg'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { operation, operations } from '../../src/contract.ts'
import { newId } from '../../src/ids.ts'
import { forAllBranches } from '../../src/modules/access/access.rules.ts'
import { makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { order } from '../money/order.ts'
import { restaurant } from './people.ts'

// Every address with an id, also those that somebody adds later: with the id of somebody else it must look as if nothing were there.
type Headers = Record<string, string>
type World = Awaited<ReturnType<typeof world>>
type Go = { ids: string[]; body?: unknown; query?: string }
let r: Awaited<ReturnType<typeof restaurant>>, plain: Client, dish = '', size = '', basil = '', every = '', here: World, there: World
const home = { label: 'Home', line1: 'Street 1', area: 'Mina', city: 'Tripoli', countryCode: 'LB', latitude: 34.4, longitude: 35.8 }, why = { reason: 'A test' }

/** One of everything in one branch, with the person who may touch it. The member of the staff may do all there is, but only in this branch. */
async function world(branchId: string) {
  const q = r.prisma, id = newId, soon = new Date(Date.now() + 9e6), person = async (key: string) => (await r.staff(key, branchId)).id
  const all = async () => { const p = (await r.staff(undefined, branchId)).id; await q.userRole.create({ data: { id: id(), userId: p, roleId: every, branchId } }); return p }
  const [boss, waiter, till, rider] = [await all(), await person('waiter'), await person('cashier'), await person('rider')], customer = (await r.customer()).id, [session, other] = [id(), id()]
  for (const s of [session, other]) await q.session.create({ data: { id: s, userId: customer, refreshTokenHash: sha256(newToken()), expiresAt: soon } })
  const line = (more: object = {}) => { const item = id(); return { item, items: { create: { id: item, productId: dish, variantId: size, productName: 'Margherita', variantName: 'One', allergens: [], isHalal: true, containsHaram: [], removedNames: [], removedNamesAr: [], basePriceMinor: 1_650n, unitPriceMinor: 1_650n, quantity: 1, lineTotalMinor: 1_650n, position: 0, ...more } } } }
  const paid = (target: object) => q.payment.create({ data: { id: id(), method: 'CASH_ON_PICKUP', status: 'CAPTURED', provider: 'cash', amountMinor: 1_650n, currency: 'USD', ...target } })
  const basket = async (owner: object) => { const cart = id(), item = id(); await q.cart.create({ data: { id: cart, branchId, ...owner, items: { create: { id: item, productId: dish, variantId: size, quantity: 1, removedIngredientIds: [], configurationKey: id() } } } }); return { cart, item } }
  /** The basket, order and payment of somebody with an account, and of a guest without one. */
  const buyer = async (cartOf: object, orderOf: object) => { const b = await basket(cartOf), dishes = line(), o = await order(r, branchId, { ...orderOf, cartId: b.cart, status: 'DELIVERED', items: dishes.items }); return { cartItem: b.item, order: o, item: dishes.item, payment: (await paid({ orderId: o })).id } }
  const guestToken = newToken(), own = await buyer({ userId: customer }, { userId: customer }), guest = await buyer({ guestTokenHash: sha256(guestToken) }, {})
  const address = (await q.address.create({ data: { id: id(), userId: customer, ...home } })).id
  const table = async () => (await q.diningTable.create({ data: { id: id(), branchId, number: id().slice(-6), seats: 4, qrToken: newToken() } })).id, [taken, free] = [await table(), await table()], tableToken = newToken(), [party, eater] = [id(), id()]
  await q.tableSession.create({ data: { id: party, tableId: taken, joinCode: '1234', approvedAt: new Date(), guests: { create: { id: eater, displayName: 'Nour', colorIndex: 0, tokenHash: sha256(tableToken) } } } })
  const shared = await basket({ tableSessionId: party }), eaten = line({ tableGuestId: eater, guestName: 'Nour' })
  await q.cartItem.update({ where: { id: shared.item }, data: { tableGuestId: eater } })
  const round = await order(r, branchId, { fulfilment: 'DINE_IN', paymentMethod: null, tableSessionId: party, roundNumber: 1, contactName: null, contactPhone: null, items: eaten.items })
  const share = (await q.billShare.create({ data: { id: id(), sessionId: party, guestId: eater, label: 'Nour', mode: 'AMOUNT', status: 'LOCKED', lockedUntil: soon, amountMinor: 100n, currency: 'USD' } })).id
  const call = (await q.serviceRequest.create({ data: { id: id(), sessionId: party, guestId: eater, type: 'CALL_WAITER' } })).id
  const fresh = await order(r, branchId, { status: 'PENDING', items: line().items }), trip = id()
  await order(r, branchId, { fulfilment: 'DELIVERY', paymentMethod: 'CASH_ON_DELIVERY', deliveryAddress: home, delivery: { create: { id: trip, riderUserId: boss, status: 'ASSIGNED', assignedAt: new Date() } } })
  const refund = async () => (await q.refund.create({ data: { id: id(), paymentId: own.payment, amountMinor: 100n, reason: 'Cold', requestedByUserId: waiter } })).id
  const [, drawer] = [await q.cashShift.create({ data: { id: id(), branchId, cashierUserId: boss, openingFloat: { USD: '0' } } }), await q.cashShift.create({ data: { id: id(), branchId, cashierUserId: till, openingFloat: { USD: '0' } } })]
  const review = (await q.review.create({ data: { id: id(), userId: customer, productId: dish, orderId: own.order, rating: 4 } })).id, ticket = (await q.supportTicket.create({ data: { id: id(), userId: customer, orderId: own.order, contact: 'lina@example.com', subject: 'Cold', message: 'It was cold' } })).id
  const device = (await q.posDevice.create({ data: { id: id(), branchId, name: 'Tablet', screen: 'WAITER', tokenHash: sha256(newToken()) } })).id, station = (await q.kitchenStation.create({ data: { id: id(), branchId, name: `Oven ${newId().slice(-6)}` } })).id
  const by = { staff: await r.cookie(boss), customer: { authorization: `Bearer ${makeAccess(r.keys, customer, session)}` }, guest: { 'x-guest-token': guestToken }, table: { 'x-table-token': tableToken } } satisfies Record<string, Headers>
  return { branchId, by, waiter, rider, own, guest, address, other, taken, free, party, eater, eaten: eaten.item, sharedItem: shared.item, share, call, round, fresh, trip, refund: await refund(), drawer: drawer.id, review, ticket, device, station }
}

/** Open to everybody on purpose. */
const open: Record<string, string> = {
  'GET /branches/{id}/slots': 'when a branch is open', 'GET /branches/{id}/plan': 'the room, without names', 'POST /branches/{id}/tables/{tableId}/join': 'whoever sits there; a party that has begun asks for its code',
  'GET /products/{slug}': 'the menu', 'GET /products/{slug}/reviews': 'published reviews', 'GET /tables/{qrToken}': 'the token is the secret', 'POST /tables/{qrToken}/join': 'the token is the secret',
  'GET /payments/callback/{provider}': 'names a company, not a person; only makes us ask that company', 'POST /payments/webhook/{provider}': 'names a company, not a person; only makes us ask that company',
  'PUT /me/favorites/{productId}': 'a dish of the menu, for my own list', 'DELETE /me/favorites/{productId}': 'a dish of the menu, from my own list',
  'GET /staff/reports/{report}': 'the name of a report; its branch is a question, see below',
}
/** `who` is the buyer: with an account or without one. */
const shop: Record<string, (w: World, who: 'own' | 'guest') => Go> = {
  'PATCH /carts/current/items/{id}': (w, who) => ({ ids: [w[who].cartItem], body: { quantity: 2, cartVersion: 1 } }), 'DELETE /carts/current/items/{id}': (w, who) => ({ ids: [w[who].cartItem], query: '?cartVersion=1' }),
  'GET /orders/{id}': (w, who) => ({ ids: [w[who].order] }), 'GET /orders/{id}/events': (w, who) => ({ ids: [w[who].order] }), 'GET /orders/{id}/receipt': (w, who) => ({ ids: [w[who].order] }), 'GET /payments/{id}': (w, who) => ({ ids: [w[who].payment] }),
  'POST /orders/{id}/cancel': (w, who) => ({ ids: [w[who].order], body: why }), 'POST /orders/{id}/payments': (w, who) => ({ ids: [w[who].order], body: { paymentMethod: 'WHISH' } }),
}
const account: Record<string, (w: World) => Go> = {
  'DELETE /auth/sessions/{id}': (w) => ({ ids: [w.other] }), 'PATCH /me/addresses/{id}': (w) => ({ ids: [w.address], body: home }), 'DELETE /me/addresses/{id}': (w) => ({ ids: [w.address] }),
  'POST /orders/{id}/reorder': (w) => ({ ids: [w.own.order] }), 'POST /orders/{id}/reviews': (w) => ({ ids: [w.own.order], body: { productId: dish, rating: 5 } }),
}
const table: Record<string, (w: World) => Go> = {
  'PATCH /table-session/items/{id}': (w) => ({ ids: [w.sharedItem], body: { quantity: 2, cartVersion: 1 } }), 'DELETE /table-session/items/{id}': (w) => ({ ids: [w.sharedItem], query: '?cartVersion=1' }),
  'DELETE /table-session/shares/{id}': (w) => ({ ids: [w.share] }), 'POST /table-session/shares/{id}/pay': (w) => ({ ids: [w.share], body: { method: 'WHISH', tipMinor: 0 } }),
}
const staff: Record<string, (w: World) => Go> = {
  'DELETE /staff/devices/{id}': (w) => ({ ids: [w.device] }),
  'GET /staff/orders/{id}': (w) => ({ ids: [w.fresh] }), 'POST /staff/orders/{id}/accept': (w) => ({ ids: [w.fresh], body: { prepMinutes: 20 } }), 'POST /staff/orders/{id}/reject': (w) => ({ ids: [w.fresh], body: why }),
  'POST /staff/orders/{id}/status': (w) => ({ ids: [w.round], body: { to: 'PREPARING', version: 1 } }), 'POST /staff/orders/{id}/cancel': (w) => ({ ids: [w.fresh], body: why }),
  'POST /staff/orders/{id}/adjustments': (w) => ({ ids: [w.round], body: { type: 'VOID', orderItemId: w.eaten, ...why } }), 'POST /staff/kitchen/items/{id}/stage': (w) => ({ ids: [w.eaten], body: { stage: 'OVEN' } }), 'POST /staff/order-items/{id}/served': (w) => ({ ids: [w.eaten] }),
  'PATCH /staff/ingredients/{id}/availability': (w) => ({ ids: [basil], body: { isAvailable: false, branchId: w.branchId } }), 'PATCH /staff/products/{id}/availability': (w) => ({ ids: [dish], body: { isAvailable: false, branchId: w.branchId } }),
  'PATCH /staff/tables/{id}': (w) => ({ ids: [w.free], body: { branchId: w.branchId, number: newId().slice(-5), seats: 2 } }), 'POST /staff/tables/{id}/qr': (w) => ({ ids: [w.free] }), 'POST /staff/tables/{id}/session': (w) => ({ ids: [w.free], body: {} }),
  'GET /staff/table-sessions/{id}': (w) => ({ ids: [w.party] }), 'POST /staff/table-sessions/{id}/approve': (w) => ({ ids: [w.party] }), 'POST /staff/table-sessions/{id}/move': (w) => ({ ids: [w.party], body: { tableId: w.free } }), 'POST /staff/table-sessions/{id}/close': (w) => ({ ids: [w.party], body: why }),
  'POST /staff/table-sessions/{id}/guests': (w) => ({ ids: [w.party], body: { displayName: 'Rita' } }), 'GET /staff/table-sessions/{id}/bill': (w) => ({ ids: [w.party] }), 'POST /staff/table-sessions/{id}/shares': (w) => ({ ids: [w.party], body: { mode: 'FULL' } }), 'DELETE /staff/table-sessions/{id}/shares/{shareId}': (w) => ({ ids: [w.party, w.share] }),
  'POST /staff/service-requests/{id}/done': (w) => ({ ids: [w.call] }), 'POST /staff/cash-shifts/{id}/close': (w) => ({ ids: [w.drawer], body: { countedCash: { USD: '0' }, ...why } }),
  'POST /staff/deliveries/{id}/assign': (w) => ({ ids: [w.trip], body: { riderUserId: w.rider } }), 'POST /staff/deliveries/{id}/status': (w) => ({ ids: [w.trip], body: { to: 'PICKED_UP' } }),
  'POST /staff/payments/{id}/refunds': (w) => ({ ids: [w.own.payment], body: { amountMinor: 100, ...why } }), 'POST /staff/payments/{id}/confirm': (w) => ({ ids: [w.own.payment] }), 'POST /staff/payments/{id}/sent-back': (w) => ({ ids: [w.own.payment], body: { amountMinor: 100, currency: 'USD', ...why } }),
  'POST /staff/refunds/{id}/approve': (w) => ({ ids: [w.refund] }), 'POST /staff/refunds/{id}/deny': (w) => ({ ids: [w.refund], body: why }), 'POST /staff/refunds/{id}/done': (w) => ({ ids: [w.refund], body: { reference: 'W-1' } }),
  'PATCH /staff/reviews/{id}': (w) => ({ ids: [w.review], body: { status: 'PUBLISHED' } }), 'PATCH /staff/tickets/{id}': (w) => ({ ids: [w.ticket], body: { status: 'IN_PROGRESS' } }),
  'PUT /staff/branches/{id}': (w) => ({ ids: [w.branchId], body: { prepMinutes: 25 } }), 'PUT /staff/branches/{id}/hours': (w) => ({ ids: [w.branchId], body: { weekly: [] } }), 'PUT /staff/branches/{id}/zones': (w) => ({ ids: [w.branchId], body: { items: [] } }), 'GET /staff/branches/{id}/zones': (w) => ({ ids: [w.branchId] }),
  'GET /staff/branches/{id}/plan': (w) => ({ ids: [w.branchId] }), 'PUT /staff/branches/{id}/plan': (w) => ({ ids: [w.branchId], body: { version: 0, floors: [], tables: [] } }),
  'PATCH /staff/people/{id}': (w) => ({ ids: [w.waiter], body: { fullName: 'New Name', email: `${newId()}@example.com`, jobTitle: 'Waiter' } }),
}

beforeAll(async () => {
  r = await restaurant('base_strangers'); [dish, size, basil, every] = [newId(), newId(), newId(), newId()]
  plain = new Client({ connectionString: r.url }); await plain.connect()
  await r.prisma.product.create({ data: { id: dish, slug: 'margherita', name: 'Margherita', description: 'x', allergens: [], variants: { create: { id: size, code: 'one', name: 'One', priceMinor: 1_650n, isDefault: true } } } })
  await r.prisma.ingredient.create({ data: { id: basil, key: 'basil', name: 'Basil', kind: 'vegetable' } })
  await r.prisma.role.create({ data: { id: every, key: 'every', name: 'Everything', homeScreen: 'ADMIN', permissions: { create: (await r.prisma.permission.findMany()).map((p) => ({ permissionId: p.id })) } } });
  [here, there] = [await world(r.A), await world(r.B)]
}, 60_000)
beforeEach(() => r.calm())
afterAll(async () => { await plain.end(); await r.app.close() })

const knock = async (name: string, { ids, body, query = '' }: Go, by: Headers) => {
  const [method = '', address = ''] = name.split(' '), left = [...ids]
  const res = await fetch(r.base + address.replace(/\{\w+\}/g, () => left.shift() ?? '') + query, { method, headers: { 'idempotency-key': newId(), ...by, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  if (res.ok) { await res.body?.cancel(); return res.status }
  const { code, details } = (await res.json() as { error: { code: string; details?: { fields?: { field: string; rule: string }[] } } }).error
  return [res.status, code, ...(details?.fields ?? []).map((x) => `${x.field} ${x.rule}`)].join(' ')
}
/** What is in every table, apart from the counters of the door itself. */
async function everything() {
  const { rows } = await plain.query<{ name: string }>(`SELECT tablename::text AS name FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('_prisma_migrations', 'rate_limits', 'idempotency_keys', 'sessions') ORDER BY 1`)
  return (await plain.query<{ name: string; sum: string }>(rows.map(({ name }) => `SELECT ${plain.escapeLiteral(name)} AS name, md5(coalesce(string_agg(t::text, ',' ORDER BY t::text), '')) AS sum FROM ${plain.escapeIdentifier(name)} t`).join(' UNION ALL ') + ' ORDER BY 1')).rows
}

const withId = operations().filter((n) => n.includes('{')), forAll = (n: string) => forAllBranches.includes(operation(n).permission ?? '')
/** Every address with the world whose things it names, and who asks. */
const all = (w: World, by: World['by']): [string, Go, Headers][] => [
  ...Object.entries(shop).flatMap(([n, go]) => (['own', 'guest'] as const).flatMap((whose): [string, Go, Headers][] => [[n, go(w, whose), whose === 'own' ? by.customer : by.guest]])),
  ...Object.entries(account).map(([n, go]): [string, Go, Headers] => [n, go(w), by.customer]), ...Object.entries(table).map(([n, go]): [string, Go, Headers] => [n, go(w), by.table]), ...Object.entries(staff).map(([n, go]): [string, Go, Headers] => [n, go(w), by.staff]),
]

it('every address with an id stands in one of the lists', () => {
  const mine = [open, shop, account, table, staff].flatMap(Object.keys)
  expect(withId.filter((n) => !forAll(n)).toSorted()).toEqual(mine.toSorted())
})
it('what belongs to somebody else is not there, and nothing changes', async () => {
  const before = await everything(), wrong: unknown[] = []
  // A guest who asks for an order of somebody with an account, and the other way round, are strangers too.
  const crossed = Object.entries(shop).flatMap(([n, go]): [string, Go, Headers][] => [[n, go(there, 'own'), here.by.guest], [n, go(there, 'guest'), here.by.customer]])
  for (const [n, go, by] of [...all(there, here.by), ...crossed]) { await r.calm(); const got = await knock(n, go, by), nothing = await knock(n, { ...go, ids: go.ids.map(() => newId()) }, by); if (got !== nothing || !['404 NOT_FOUND', '409 REVIEW_NOT_ALLOWED'].includes(String(got))) wrong.push([n, got, nothing]) }
  expect(wrong).toEqual([])
  expect(await everything()).toEqual(before)
}, 60_000)
it('whoever works in one branch changes nothing that all branches share', async () => {
  const before = await everything(), names = withId.filter(forAll), got: Record<string, unknown> = {}
  for (const n of names) { await r.calm(); got[n] = await knock(n, { ids: Array<string>(3).fill(newId()), ...(n.startsWith('GET') ? {} : { body: {} }) }, here.by.staff) }
  expect(got).toEqual(Object.fromEntries(names.map((n) => [n, '403 FORBIDDEN'])))
  expect(await everything()).toEqual(before)
}, 60_000)
it('the right person gets in with the same question', async () => {
  const wrong: unknown[] = [], numbers = all(there, there.by).map((_, i) => i)
  // Each question gets its own things, because the one before has closed, moved or deleted them.
  const one = async (i: number) => {
    const w = await world(r.B), ask = all(w, w.by)[i], got = ask && await knock(...ask)
    // Refused for another reason is fine here: then the question was looked at.
    if (!ask || /^40[134]/.test(String(got))) wrong.push([ask?.[0], got])
  }
  while (numbers.length) { await r.calm(); await Promise.all(numbers.splice(0, 8).map(one)) }
  expect(wrong).toEqual([])
}, 110_000)
it('a list of another branch is not there either', async () => {
  // My own drawer is asked for by who I am. With the wrong branch the answer is that I have none there.
  const lists = operations().filter((n) => n !== 'GET /staff/cash-shifts/current' && operation(n).by.includes('staffCookie') && !operation(n).wrongIn('query', { branchId: r.B }).some((x) => x.field === 'branchId')), got: Record<string, unknown> = {}
  expect(lists.length).toBeGreaterThan(12)
  for (const n of lists) { await r.calm(); got[n] = await knock(n, { ids: ['sales'], query: `?branchId=${r.B}` }, here.by.staff) }
  expect(got).toEqual(Object.fromEntries(lists.map((n) => [n, '404 NOT_FOUND'])))
}, 60_000)
it('an id of somebody else inside a request is refused too', async () => {
  const [w, x] = [here, there], before = await everything(), item = { variantId: size, quantity: 1, choices: [] }, usd = [{ currency: 'USD', amountMinor: 5_000 }]
  const asks: [string, Go, Headers, string?][] = [
    ['POST /support/tickets', { ids: [], body: { contact: 'a@example.com', subject: 'Cold', message: 'It was cold', orderId: x.own.order } }, w.by.customer, 'orderId unknown'],
    ['POST /table-session/requests', { ids: [], body: { type: 'CASH', shareId: x.share } }, w.by.table, 'shareId unknown'],
    ['POST /table-session/shares', { ids: [], body: { mode: 'BY_ITEM', orderItems: [{ orderItemId: x.eaten }] } }, w.by.table],
    ['POST /branches/{id}/tables/{tableId}/join', { ids: [w.branchId, x.free], body: { displayName: 'Rita' } }, {}],
    ['POST /staff/devices', { ids: [], body: { name: 'Tablet', screen: 'WAITER', branchId: x.branchId } }, w.by.staff],
    ['POST /staff/devices', { ids: [], body: { name: 'Tablet', screen: 'KITCHEN', branchId: w.branchId, stationId: x.station } }, w.by.staff],
    ['POST /staff/tables', { ids: [], body: { branchId: x.branchId, number: 'Z1', seats: 2 } }, w.by.staff],
    ['PATCH /staff/tables/{id}', { ids: [w.free], body: { branchId: x.branchId, number: 'Z1', seats: 2 } }, w.by.staff, 'branchId other'],
    ['POST /staff/tables/{id}/session', { ids: [w.free], body: { waiterUserId: x.waiter } }, w.by.staff, 'waiterUserId unknown'],
    ['POST /staff/table-sessions/{id}/move', { ids: [w.party], body: { tableId: x.free } }, w.by.staff],
    ['POST /staff/table-sessions/{id}/shares', { ids: [w.party], body: { mode: 'BY_ITEM', orderItems: [{ orderItemId: x.eaten }] } }, w.by.staff],
    ['POST /staff/table-sessions/{id}/shares', { ids: [w.party], body: { mode: 'AMOUNT', amountMinor: 100, guestId: x.eater } }, w.by.staff, 'guestId unknown'],
    ['DELETE /staff/table-sessions/{id}/shares/{shareId}', { ids: [w.party, x.share] }, w.by.staff],
    ['POST /staff/orders/{id}/adjustments', { ids: [w.round], body: { type: 'VOID', orderItemId: x.eaten, ...why } }, w.by.staff],
    ['POST /staff/orders', { ids: [], body: { branchId: x.branchId, fulfilment: 'PICKUP', items: [item], contact: { name: 'Lina' }, paymentMethod: 'CASH_ON_PICKUP' } }, w.by.staff],
    ['POST /staff/orders', { ids: [], body: { branchId: w.branchId, fulfilment: 'DINE_IN', tableSessionId: x.party, items: [item] } }, w.by.staff],
    ['POST /staff/cash-shifts', { ids: [], body: { branchId: x.branchId, openingFloat: { USD: '0' } } }, w.by.staff],
    ['POST /staff/payments/cash', { ids: [], body: { orderId: x.fresh, tendered: usd } }, w.by.staff], ['POST /staff/payments/cash', { ids: [], body: { billShareId: x.share, tendered: usd } }, w.by.staff],
    ['POST /staff/payments/qr', { ids: [], body: { orderId: x.fresh } }, w.by.staff], ['POST /staff/payments/qr', { ids: [], body: { billShareId: x.share } }, w.by.staff],
    ['POST /staff/deliveries/{id}/assign', { ids: [w.trip], body: { riderUserId: x.rider } }, w.by.staff, 'riderUserId rider'],
    ['POST /staff/people', { ids: [], body: { fullName: 'New Name', email: 'new@example.com', jobTitle: 'Waiter', branchId: x.branchId } }, w.by.staff],
    ['PATCH /staff/people/{id}', { ids: [w.waiter], body: { fullName: 'New Name', email: 'new@example.com', jobTitle: 'Waiter', branchId: x.branchId } }, w.by.staff],
  ]
  const got: unknown[] = []
  for (const [n, go, by] of asks) { await r.calm(); got.push([n, await knock(n, go, by)]) }
  expect(got).toEqual(asks.map(([n, , , field]) => [n, field ? `422 VALIDATION_FAILED ${field}` : '404 NOT_FOUND']))
  expect(await everything()).toEqual(before)
}, 60_000)
