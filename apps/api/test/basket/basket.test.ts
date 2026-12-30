import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { connect } from '../../prisma/db.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { Database } from '../../src/database.ts'
import { newId } from '../../src/ids.ts'
import { KeyRing, makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { Baskets, dropOld } from '../../src/modules/cart/baskets.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'
import { order } from '../money/order.ts'
import { need } from '../rules/screens.ts'

type Headers = Record<string, string>
type Line = { id: string; name: string; nameAr: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; isAvailable: boolean; note: string | null; removed: string[]; containsHaram: string[]; choices: { optionId: string; name: string; portion: string; priceDeltaMinor: number }[] }
type Quote = Record<'subtotalMinor' | 'discountMinor' | 'deliveryFeeMinor' | 'taxMinor' | 'tipMinor' | 'serviceChargeMinor' | 'totalMinor', number>
type Cart = { id: string; version: number; branchId: string; fulfilment: string; couponCode: string | null; items: Line[]; quote: Quote; guestToken?: string }
type Answer = { status: number; code: string | undefined; details: Record<string, unknown>; cart: Cart }

let s: Awaited<ReturnType<typeof start>>, beirut = '', tripoli = ''
beforeAll(async () => {
  const url = await freshDatabase('basket'), db = connect(url)
  await seedDemo(db)
  await db.$disconnect()
  // The server takes old baskets away by itself as soon as it starts. Here only the test does it.
  s = await start(url, {}, { JOBS: 'apart' })
  ;[beirut, tripoli] = await Promise.all(['Beirut', 'Tripoli'].map(async (name) => (await s.db.apart.branch.findFirstOrThrow({ where: { name } })).id)) as [string, string]
})
beforeEach(() => s.db.apart.rateLimit.deleteMany())
afterAll(() => s.app.close())

const ask = async (method: string, path: string, body?: unknown, by: Headers = {}): Promise<Answer> => {
  const r = await s.call(method, path, body, { 'idempotency-key': randomUUID(), ...by })
  return { status: r.status, code: r.json.error?.code, details: (r.json.error?.details ?? {}) as Record<string, unknown>, cart: r.json as unknown as Cart }
}
const ok = async (method: string, path: string, body?: unknown, by: Headers = {}) => { const a = await ask(method, path, body, by); expect(a.status, `${method} ${path}: ${a.code} ${JSON.stringify(a.details)}`).toBe(200); return a.cart }
const guest = async (more = {}) => { const c = await ok('POST', '/carts', { branchId: beirut, fulfilment: 'PICKUP', ...more }); return { cart: c, by: { 'x-guest-token': need(c.guestToken) } } }
async function customer() {
  const id = newId(), session = newId(), { keys } = s.app.get(KeyRing)
  await s.db.apart.user.create({ data: { id, email: `${id}@example.com`, fullName: 'Lina Example' } })
  await s.db.apart.session.create({ data: { id: session, userId: id, refreshTokenHash: sha256(newToken()), expiresAt: new Date(Date.now() + 3_600_000) } })
  return { id, by: { authorization: `Bearer ${makeAccess(keys, id, session)}` } }
}
/** A pizza in one size, and what may go on it. */
async function dish(slug: string, code = 'M') {
  const p = await s.db.apart.product.findUniqueOrThrow({ where: { slug }, include: { variants: true, ingredients: { include: { ingredient: true } } } }), v = need(p.variants.find((x) => x.code === code))
  return { id: p.id, variantId: v.id, price: Number(v.priceMinor), off: need(p.ingredients.find((x) => x.isRemovable)) }
}
async function option(key: string) { const o = await s.db.apart.customizationOption.findFirstOrThrow({ where: { ingredient: { key }, group: { allowsHalves: true } } }); return { id: o.id, price: Number(o.priceDeltaMinor), ingredientId: need(o.ingredientId) } }
const add = (by: Headers, cartVersion: number, body: object) => ok('POST', '/carts/current/items', { quantity: 1, choices: [], cartVersion, ...body }, by)
const adds = (c: Cart) => { const q = c.quote; return q.totalMinor === q.subtotalMinor - q.discountMinor + q.deliveryFeeMinor + q.taxMinor + q.serviceChargeMinor + q.tipMinor && q.subtotalMinor === c.items.reduce((a, l) => a + l.lineTotalMinor, 0) }

describe('old baskets (BR-23)', () => {
  it('are taken away after 30 days, but not with an order or while the table is open', async () => {
    const db = s.app.get(Database), { cart } = db.apart, days = (n: number) => new Date(Date.now() - n * 86_400_000), m = await dish('margherita'), table = await db.apart.diningTable.findFirstOrThrow({ where: { branchId: beirut, sessions: { none: {} } } })
    const make = async (more: object = {}, updatedAt = days(31)) => { const id = newId(); await cart.create({ data: { id, branchId: beirut, guestTokenHash: sha256(newToken()), updatedAt, items: { create: { id: newId(), productId: m.id, variantId: m.variantId, configurationKey: sha256(id), quantity: 1 } }, ...more } }); return id }
    const party = async (closedAt: Date | null) => { const id = newId(); await db.apart.tableSession.create({ data: { id, tableId: table.id, joinCode: '1234', openedAt: days(40), status: closedAt ? 'CLOSED' : 'OPEN', closedAt } }); return { guestTokenHash: null, tableSessionId: id } }
    const old = [await make(), await make({ status: 'MERGED' }), await make({}, days(40)), await make(await party(days(31)))]
    const stays = [await make({}, days(29)), await make(await party(null)), await make({ status: 'CONVERTED' })], ordered = await make(), paid = await order({ prisma: db.apart }, beirut, { cartId: ordered })
    const left = async () => (await cart.findMany({ where: { id: { in: [...old, ...stays, ordered] } } })).map((c) => c.id).sort()
    // The oldest first, some at a time, and two workers do no harm.
    expect([await dropOld(db, new Date(), 1), await left()]).toEqual([true, [...old.filter((_, i) => i !== 2), ...stays, ordered].sort()])
    await Promise.all([dropOld(db), dropOld(db)])
    expect([await dropOld(db), await left()]).toEqual([false, [...stays, ordered].sort()])
    expect([await db.apart.cartItem.count({ where: { cartId: { in: old } } }), (await db.apart.order.findUniqueOrThrow({ where: { id: paid } })).cartId]).toEqual([0, ordered])
  })
})

describe('AC-04', () => {
  it('the same pizza with other choices is a second line, the same choices add up in any order', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), [a, b] = [await option('black-olives'), await option('mushrooms')]
    const one = await add(by, cart.version, { variantId: m.variantId }), two = await add(by, one.version, { variantId: m.variantId, choices: [{ optionId: a.id }, { optionId: b.id }] })
    expect(two.items.map((l) => l.quantity)).toEqual([1, 1])
    const three = await add(by, two.version, { variantId: m.variantId, quantity: 2, choices: [{ optionId: b.id, portion: 'WHOLE', intensity: 'NORMAL', quantity: 1 }, { optionId: a.id }] })
    expect(three.items.map((l) => [l.quantity, l.unitPriceMinor])).toEqual([[1, m.price], [3, m.price + a.price + b.price]])
    // Both halves are the whole pizza, one half is not.
    const four = await add(by, three.version, { variantId: m.variantId, choices: [{ optionId: b.id }, { optionId: a.id, portion: 'RIGHT' }, { optionId: a.id, portion: 'LEFT' }] })
    expect(four.items.map((l) => l.quantity)).toEqual([1, 4])
    const five = await add(by, four.version, { variantId: m.variantId, choices: [{ optionId: a.id, portion: 'LEFT' }] }), six = await add(by, five.version, { variantId: m.variantId, note: 'well done' }), seven = await add(by, six.version, { variantId: m.variantId, removedIngredientIds: [m.off.ingredientId] })
    expect(seven.items.map((l) => [l.quantity, l.unitPriceMinor])).toEqual([[1, m.price], [4, m.price + a.price + b.price], [1, m.price + Math.ceil(a.price / 2)], [1, m.price], [1, m.price]])
    expect([seven.items[3]?.note, seven.items[4]?.removed, seven.items[0]?.nameAr.length ?? 0, adds(seven)]).toEqual(['well done', [m.off.ingredient.name], expect.any(Number) as number, true])
  })
  it('an old version is refused with the basket as it is now, and nothing is lost', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), one = await add(by, cart.version, { variantId: m.variantId })
    const late = await ask('POST', '/carts/current/items', { variantId: m.variantId, quantity: 5, choices: [], note: 'late', cartVersion: cart.version }, by)
    expect([late.status, late.code, (late.details['cart'] as Cart).items.length, (late.details['cart'] as Cart).version]).toEqual([409, 'CART_VERSION_CONFLICT', 1, one.version])
    // Two phones at the same moment: one wins, the other hears it.
    const both = await Promise.all(['a', 'b'].map((note) => ask('POST', '/carts/current/items', { variantId: m.variantId, quantity: 1, choices: [], note, cartVersion: one.version }, by)))
    expect(both.map((x) => x.status).toSorted()).toEqual([200, 409])
    expect((await ok('GET', '/carts/current', undefined, by)).items).toHaveLength(2)
    const line = need(one.items[0]).id
    expect((await Promise.all([ask('PATCH', `/carts/current/items/${line}`, { quantity: 2, cartVersion: 1 }, by), ask('DELETE', `/carts/current/items/${line}?cartVersion=1`, undefined, by), ask('PATCH', '/carts/current', { tipMinor: 5, cartVersion: 1 }, by)])).map((x) => x.code)).toEqual(Array(3).fill('CART_VERSION_CONFLICT'))
  })
  it('a retry with the same key adds once', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), key = { ...by, 'idempotency-key': randomUUID() }, body = { variantId: m.variantId, quantity: 1, choices: [], cartVersion: cart.version }
    const [x, y] = [await ok('POST', '/carts/current/items', body, key), await ok('POST', '/carts/current/items', body, key)]
    expect([y, (await ok('GET', '/carts/current', undefined, by)).items[0]?.quantity]).toEqual([x, 1])
  })
})

describe('whose basket', () => {
  it('nobody without a token reads one, and a token opens only its own', async () => {
    const a = await guest(), b = await guest(), m = await dish('margherita'), mine = await add(a.by, 1, { variantId: m.variantId }), line = need(mine.items[0]).id
    expect((await Promise.all([ask('GET', '/carts/current'), ask('GET', '/carts/current', undefined, { 'x-guest-token': newToken() })])).map((x) => x.status)).toEqual([401, 401])
    expect((await ok('GET', '/carts/current', undefined, b.by)).items).toEqual([])
    expect((await Promise.all([ask('PATCH', `/carts/current/items/${line}`, { quantity: 9, cartVersion: 1 }, b.by), ask('DELETE', `/carts/current/items/${line}?cartVersion=1`, undefined, b.by)])).map((x) => x.status)).toEqual([404, 404])
    const c = await customer()
    expect((await ask('GET', '/carts/current', undefined, c.by)).status).toBe(404)
    expect(mine.guestToken).toBeUndefined()
    expect(await s.db.apart.cart.count({ where: { guestTokenHash: need(a.cart.guestToken) } })).toBe(0)
  })
  it('asking again gives the same one, also twenty times at once, and an old one is over after 30 days', async () => {
    const c = await customer(), all = await Promise.all(Array.from({ length: 20 }, () => ok('POST', '/carts', { branchId: beirut, fulfilment: 'PICKUP' }, c.by))), g = await guest()
    expect(new Set(all.map((x) => x.id)).size).toBe(1)
    expect((await ok('POST', '/carts', { branchId: tripoli, fulfilment: 'DELIVERY' }, g.by))).toMatchObject({ id: g.cart.id, branchId: beirut })
    await s.db.apart.$executeRaw`UPDATE carts SET updated_at = now() - interval '31 days' WHERE id = ANY(${[need(all[0]).id, g.cart.id]}::uuid[])`
    expect((await Promise.all([ask('GET', '/carts/current', undefined, c.by), ask('GET', '/carts/current', undefined, g.by)])).map((x) => x.status)).toEqual([404, 404])
    const fresh = await ok('POST', '/carts', { branchId: tripoli, fulfilment: 'PICKUP' }, c.by), again = await ok('POST', '/carts', { branchId: beirut, fulfilment: 'PICKUP' }, g.by)
    expect([fresh.id === all[0]?.id, fresh.branchId, again.id === g.cart.id, typeof again.guestToken]).toEqual([false, tripoli, false, 'string'])
  })
  it('after sign-in: same lines add up to 20, others stay, and the branch of the guest wins', async () => {
    const c = await customer(), g = await guest({ branchId: tripoli }), m = await dish('margherita'), p = await dish('pepperoni')
    let mine = await ok('POST', '/carts', { branchId: beirut, fulfilment: 'DELIVERY' }, c.by), theirs = g.cart
    mine = await add(c.by, mine.version, { variantId: m.variantId, quantity: 15 }); mine = await add(c.by, mine.version, { variantId: p.variantId })
    theirs = await add(g.by, theirs.version, { variantId: m.variantId, quantity: 12 }); theirs = await add(g.by, theirs.version, { variantId: m.variantId, note: 'crisp' })
    const merge = () => ask('POST', '/carts/merge', { guestToken: g.cart.guestToken }, c.by), [one, two] = await Promise.all([merge(), merge()]), now = await ok('GET', '/carts/current', undefined, c.by)
    expect([one.status, two.status, now.branchId, now.fulfilment, now.id]).toEqual([200, 200, tripoli, 'PICKUP', mine.id])
    expect(now.items.map((l) => [l.quantity, l.note]).toSorted()).toEqual([[1, 'crisp'], [1, null], [20, null]].toSorted())
    expect((await ask('GET', '/carts/current', undefined, g.by)).status).toBe(404)
    const nobody = await customer()
    expect((await ask('POST', '/carts/merge', { guestToken: newToken() }, nobody.by)).status).toBe(422)
    const other = await guest(); await add(other.by, 1, { variantId: p.variantId })
    expect((await ok('POST', '/carts/merge', { guestToken: other.cart.guestToken }, nobody.by)).items).toHaveLength(1)
  })
})

describe('changing a line', () => {
  it('keeps what is left out, and becomes one with its twin', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), large = await dish('margherita', 'L'), p = await dish('pepperoni'), o = await option('black-olives')
    let c = await add(by, cart.version, { variantId: m.variantId, choices: [{ optionId: o.id }], note: 'crisp' }); c = await add(by, c.version, { variantId: m.variantId, quantity: 3 })
    const id = need(c.items[0]).id, edit = async (body: object) => (c = await ok('PATCH', `/carts/current/items/${id}`, { cartVersion: c.version, ...body }, by))
    await edit({ variantId: large.variantId, quantity: 2 })
    expect(c.items[0]).toMatchObject({ id, quantity: 2, unitPriceMinor: large.price + o.price, note: 'crisp', choices: [{ optionId: o.id, portion: 'WHOLE', priceDeltaMinor: o.price }] })
    await edit({ otherHalfProductId: p.id })
    expect(c.items[0]).toMatchObject({ otherHalfName: 'Pepperoni', otherHalfNameAr: expect.any(String) as string })
    expect(c.items[0]?.unitPriceMinor).toBe(Math.max(large.price, (await dish('pepperoni', 'L')).price) + o.price)
    await edit({ otherHalfProductId: null, variantId: m.variantId, choices: [], note: '' })
    expect(c.items.map((l) => [l.id, l.quantity, l.note])).toEqual([[id, 5, null]])
    expect((await ask('PATCH', `/carts/current/items/${id}`, { cartVersion: c.version, variantId: p.variantId }, by)).status).toBe(422)
    expect((await ok('DELETE', `/carts/current/items/${id}?cartVersion=${c.version}`, undefined, by))).toMatchObject({ items: [], quote: { totalMinor: 0 } })
  })
  it('refuses what cannot be made and more than 50 lines', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), o = await option('black-olives'), put = (body: object) => ask('POST', '/carts/current/items', { variantId: m.variantId, quantity: 1, choices: [], cartVersion: cart.version, ...body }, by)
    expect((await Promise.all([put({ choices: [{ optionId: randomUUID() }] }), put({ choices: [{ optionId: o.id }, { optionId: o.id }] }), put({ removedIngredientIds: [randomUUID()] }), put({ variantId: randomUUID() }), put({ quantity: 21 }), put({ note: 'a\u0000b' })])).map((x) => x.code)).toEqual(['OPTION_RULE_VIOLATED', 'OPTION_RULE_VIOLATED', 'OPTION_RULE_VIOLATED', 'NOT_FOUND', 'VALIDATION_FAILED', 'VALIDATION_FAILED'])
    await s.db.apart.cartItem.createMany({ data: Array.from({ length: 50 }, (_, i) => ({ id: newId(), cartId: cart.id, productId: m.id, variantId: m.variantId, quantity: 1, note: `n${i}`, configurationKey: sha256(`n${i}`) })) })
    expect([(await put({})).code, (await ok('GET', '/carts/current', undefined, by)).items.length]).toEqual(['VALIDATION_FAILED', 50])
  })
})

describe('the prices of now', () => {
  it('follow the menu, and what ran out is marked and cannot be ordered', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), p = await dish('pepperoni'), o = await option('black-olives'), q = s.db.apart, order = (id: string, version: number) => s.app.get(Database).transaction(() => s.app.get(Baskets).forOrder(id, version))
    let c = await add(by, cart.version, { variantId: m.variantId, choices: [{ optionId: o.id }] }); c = await add(by, c.version, { variantId: p.variantId, quantity: 2 })
    const now = () => ok('GET', '/carts/current', undefined, by)
    try {
      await q.productVariant.update({ where: { id: p.variantId }, data: { priceMinor: p.price + 100 } })
      const dearer = await now()
      expect([dearer.items[1]?.lineTotalMinor, dearer.version, adds(dearer)]).toEqual([2 * (p.price + 100), c.version, true])
      await q.branchIngredientAvailability.create({ data: { branchId: beirut, ingredientId: o.ingredientId ?? '', isAvailable: false } })
      expect((await now()).items).toMatchObject([{ isAvailable: false, missing: [{ name: 'Black olives' }] }, { isAvailable: true, missing: [] }])
      const refused = await ask('POST', '/carts/current/items', { variantId: m.variantId, quantity: 1, choices: [{ optionId: o.id }], cartVersion: c.version }, by)
      expect([refused.status, refused.code, refused.details['missing']]).toMatchObject([409, 'ITEM_UNAVAILABLE', [{ name: 'Black olives' }]])
      await expect(order(c.id, c.version)).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE', details: { items: [{ id: need(c.items[0]).id, guestId: null, missing: [{ name: 'Black olives' }] }] } })
      // It may still become less, and in the other branch it is there.
      c = await ok('PATCH', `/carts/current/items/${need(c.items[0]).id}`, { quantity: 1, cartVersion: c.version }, by)
      c = await ok('PATCH', '/carts/current', { branchId: tripoli, cartVersion: c.version }, by)
      expect(c.items.map((l) => l.isAvailable)).toEqual([true, true])
      const ready = await order(c.id, c.version)
      expect([Number(ready.quote.totalMinor), ready.lines[0]?.choices[0]?.groupName.length ?? 0, ready.lines[0]?.basePriceMinor]).toEqual([c.quote.totalMinor, expect.any(Number) as number, BigInt(m.price)])
      await expect(order(c.id, c.version - 1)).rejects.toMatchObject({ code: 'CART_VERSION_CONFLICT' })
      // Hidden, taken off the menu, its size gone: the guest still sees what it was.
      for (const change of [{ isActive: false }, { deletedAt: new Date() }]) {
        await q.product.update({ where: { id: p.id }, data: change })
        expect((await now()).items[1]).toMatchObject({ name: 'Pepperoni', isAvailable: false, unitPriceMinor: p.price + 100 })
        await q.product.update({ where: { id: p.id }, data: { isActive: true, deletedAt: null } })
      }
      await q.productVariant.update({ where: { id: m.variantId }, data: { isActive: false } })
      expect((await now()).items[0]).toMatchObject({ isAvailable: false, choices: [{ optionId: o.id }] })
    } finally {
      await q.productVariant.update({ where: { id: m.variantId }, data: { isActive: true } }); await q.productVariant.update({ where: { id: p.variantId }, data: { priceMinor: p.price } })
      await q.branchIngredientAvailability.deleteMany({ where: { ingredientId: o.ingredientId ?? '', branchId: beirut } })
    }
  })
  it('a delivery costs the fee, not less than the least, and only where the branch goes', async () => {
    const c = await customer(), m = await dish('margherita'), b = await s.db.apart.branch.findUniqueOrThrow({ where: { id: beirut } }), here = { latitude: Number(b.latitude), longitude: Number(b.longitude) }
    const order = (version: number, to?: object) => s.app.get(Database).transaction(() => s.app.get(Baskets).forOrder(cart.id, version, to as typeof here))
    let cart = await ok('POST', '/carts', { branchId: beirut, fulfilment: 'DELIVERY' }, c.by)
    await expect(order(cart.version, here)).rejects.toMatchObject({ code: 'CART_EMPTY' })
    expect(cart.quote.totalMinor).toBe(0)
    cart = await add(c.by, cart.version, { variantId: m.variantId }); cart = await ok('PATCH', '/carts/current', { tipMinor: 150, cartVersion: cart.version }, c.by)
    expect([cart.quote.deliveryFeeMinor, cart.quote.tipMinor, adds(cart)]).toEqual([Number(b.deliveryFeeMinor), 150, true])
    await expect(order(cart.version, { latitude: 0, longitude: 0 })).rejects.toMatchObject({ code: 'OUT_OF_ZONE' })
    await expect(order(cart.version)).rejects.toMatchObject({ code: 'OUT_OF_ZONE' })
    await s.db.apart.branch.update({ where: { id: beirut }, data: { minOrderMinor: 100_000 } })
    try { await expect(order(cart.version, here)).rejects.toMatchObject({ code: 'BELOW_MINIMUM' }) } finally { await s.db.apart.branch.update({ where: { id: beirut }, data: { minOrderMinor: b.minOrderMinor } }) }
    expect((await ask('PATCH', '/carts/current', { branchId: randomUUID(), cartVersion: cart.version }, c.by)).status).toBe(422)
    expect((await ok('GET', '/carts/current', undefined, c.by)).version).toBe(cart.version)
  })
  it('a code counts, stays when it does not fit any more, and stops an order when it is over', async () => {
    const { by, cart } = await guest(), m = await dish('margherita'), code = (code: string) => ask('PUT', '/carts/current/coupon', { code }, by), coupon = await s.db.apart.coupon.findFirstOrThrow({ include: { promotion: true } }), least = Number(coupon.promotion.minSubtotalMinor)
    expect([(await code('NOPE')).details['reason'], (await code(coupon.code)).details]).toEqual(['unknown', { reason: 'minimum', needMinor: least }])
    let c = await add(by, cart.version, { variantId: m.variantId, quantity: 2 })
    c = (await code(` ${coupon.code.toLowerCase()} `)).cart
    expect([c.couponCode, c.quote.discountMinor, adds(c)]).toEqual([coupon.code, Number(coupon.promotion.value), true])
    await s.db.apart.coupon.update({ where: { id: coupon.id }, data: { isActive: false } })
    const over = await ok('GET', '/carts/current', undefined, by)
    expect([over.couponCode, over.quote.discountMinor]).toEqual([coupon.code, 0])
    await expect(s.app.get(Database).transaction(() => s.app.get(Baskets).forOrder(c.id, c.version))).rejects.toMatchObject({ code: 'COUPON_INVALID', details: { reason: 'ended' } })
    expect((await ok('DELETE', '/carts/current/coupon', undefined, by)).couponCode).toBeNull()
    await s.db.apart.coupon.update({ where: { id: coupon.id }, data: { isActive: true } })
  })
})
