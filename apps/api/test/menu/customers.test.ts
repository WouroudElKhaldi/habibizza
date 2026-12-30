import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { newId } from '../../src/ids.ts'
import { makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { restaurant } from '../base/people.ts'
import { order } from '../money/order.ts'
import { need } from '../rules/screens.ts'

type Head = Record<string, string>
type Page<T> = { items: T[]; nextCursor: string | null }
type Review = { id: string; rating: number; comment: string | null; authorName: string; status: string }
type Ticket = { id: string; subject: string; message: string; status: string }
type Message = { id: string; type: string; title: string; body: string; orderId: string | null; readAt: string | null }
let r: Awaited<ReturnType<typeof restaurant>>, boss: Head, manager: Head, elsewhere: Head
const dishes: Record<string, string> = {}
const dish = (name: string) => need(dishes[name])
beforeAll(async () => {
  r = await restaurant('customers')
  boss = await r.cookie((await r.staff('owner')).id)
  manager = await r.cookie((await r.staff('manager', r.A)).id)
  elsewhere = await r.cookie((await r.staff('manager', r.B)).id)
  for (const slug of ['margherita', 'funghi', 'cola']) {
    dishes[slug] = newId()
    await r.prisma.product.create({ data: { id: dishes[slug], slug, name: slug, description: 'x', allergens: [], variants: { create: { id: newId(), code: 'one', name: 'One', priceMinor: 900n, isDefault: true } } } })
  }
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())
const fields = (a: { status: number; details: Record<string, unknown> | undefined }) => [a.status, (a.details?.['fields'] as { rule: string }[] | undefined)?.[0]?.rule]
async function signedIn(name = 'Lina Example') {
  const { id, email } = await r.customer(), session = newId()
  await r.prisma.user.update({ where: { id }, data: { fullName: name } })
  await r.prisma.session.create({ data: { id: session, userId: id, refreshTokenHash: sha256(newToken()), expiresAt: new Date(Date.now() + 9e6) } })
  return { id, email, head: { authorization: `Bearer ${makeAccess(r.keys, id, session)}` } as Head }
}
const line = (productId: string, more: object = {}, position = 0) => ({ id: newId(), productId, productName: 'Dish', variantName: 'One', allergens: [], isHalal: true, containsHaram: [], removedNames: [], removedNamesAr: [], basePriceMinor: 900n, unitPriceMinor: 900n, quantity: 1, lineTotalMinor: 900n, position, ...more })
const eaten = (userId: string, items: object[], more: object = {}, branch = r.A) => order(r, branch, { status: 'DELIVERED', userId, items: { create: items }, ...more })

describe('recommendations', () => {
  it('start with what was eaten most, then the rest of the same categories, and keep halal for who eats halal', async () => {
    const [pizzas, drinks] = [newId(), newId()], own: Record<string, string> = {}
    for (const [id, slug] of [[pizzas, 'rec-pizzas'], [drinks, 'rec-drinks']] as const) await r.prisma.category.create({ data: { id, slug, name: slug } })
    for (const [i, slug] of ['rec-often', 'rec-lately', 'rec-new', 'rec-pork', 'rec-water'].entries()) {
      const id = own[slug] = newId()
      await r.prisma.product.create({ data: { id, slug, name: slug, description: 'x', allergens: [], sortOrder: 900 + i, dietaryTags: slug === 'rec-pork' ? ['contains-pork'] : [], categories: { create: { categoryId: slug === 'rec-water' ? drinks : pizzas } }, variants: { create: { id: newId(), code: 'one', name: 'One', priceMinor: 900n, isDefault: true } } } })
    }
    await r.calm()
    const id = (slug: string) => need(own[slug]), me = await signedIn(), stranger = await signedIn(), ago = (days: number) => ({ createdAt: new Date(Date.now() - days * 864e5) })
    const ask = async (head: Head, query = '') => (await r.ask<Page<{ id: string }>>('GET', `/me/recommendations${query}`, undefined, head)).json, ids = async (head: Head) => (await ask(head)).items.map((x) => x.id)
    await eaten(me.id, [line(id('rec-often'))], ago(9)); await eaten(me.id, [line(id('rec-often')), line(id('rec-often'), {}, 1)], ago(8)); await eaten(me.id, [line(id('rec-lately'))], ago(1))
    await order(r, r.A, { status: 'CANCELLED', userId: me.id, items: { create: [line(id('rec-water'))] } })
    expect([await ids(me.head), await ids(stranger.head)]).toEqual([[id('rec-often'), id('rec-lately'), id('rec-new')], []])
    const first = await ask(me.head, '?limit=2'), rest = await ask(me.head, `?limit=2&cursor=${first.nextCursor}`)
    expect([first.items.length, rest.items.map((x) => x.id), rest.nextCursor]).toEqual([2, [id('rec-new')], null])
    await eaten(me.id, [line(id('rec-water'), { isHalal: false, containsHaram: ['alcohol'], otherHalfProductId: id('rec-lately'), otherHalfProductName: 'Dish' })], ago(0))
    expect(await ids(me.head)).toEqual([id('rec-lately'), id('rec-often'), id('rec-water'), id('rec-new'), id('rec-pork')])
    expect([(await r.ask('GET', '/me/recommendations', undefined, {})).status, (await r.ask('GET', '/me/recommendations', undefined, boss)).status]).toEqual([401, 401])
  })
})

describe('favourites', () => {
  const list = async (head: Head, query = '') => (await r.ask<Page<{ id: string }>>('GET', `/me/favorites${query}`, undefined, head)).json, put = (id: string, head: Head) => r.ask('PUT', `/me/favorites/${id}`, undefined, head)
  it('are saved once, shown newest first, and page by page', async () => {
    const me = await signedIn(), other = await signedIn()
    for (const d of ['margherita', 'funghi', 'cola', 'margherita']) expect((await put(dish(d), me.head)).status).toBe(204)
    expect([(await list(me.head)).items.map((x) => x.id), (await list(other.head)).items]).toEqual([[dish('cola'), dish('funghi'), dish('margherita')], []])
    const first = await list(me.head, '?limit=2'), rest = await list(me.head, `?limit=2&cursor=${first.nextCursor}`)
    expect([first.items.length, rest.items.map((x) => x.id), rest.nextCursor]).toEqual([2, [dish('margherita')], null])
    expect([(await r.ask('DELETE', `/me/favorites/${dish('cola')}`, undefined, me.head)).status, (await r.ask('DELETE', `/me/favorites/${dish('cola')}`, undefined, me.head)).status, (await list(me.head)).items.length]).toEqual([204, 204, 2])
    expect([(await put(newId(), me.head)).status, (await put(dish('cola'), {})).status, (await put(dish('cola'), boss)).status]).toEqual([404, 401, 401])
  })
})

describe('reviews', () => {
  const rate = (orderId: string, productId: string, head: Head, more: object = {}) => r.ask<Review>('POST', `/orders/${orderId}/reviews`, { productId, rating: 4, ...more }, head)
  const read = async () => (await r.ask<Page<Review>>('GET', '/products/funghi/reviews')).json.items, set = (id: string, status: string, by = manager) => r.ask<Review>('PATCH', `/staff/reviews/${id}`, { status }, by)
  it('only for what was delivered to this person, and once', async () => {
    const me = await signedIn(), other = await signedIn(), id = await eaten(me.id, [line(dish('margherita'), { otherHalfProductId: dish('funghi'), otherHalfProductName: 'Funghi' }), line(dish('cola'), {}, 1)])
    const both = await Promise.all([rate(id, dish('margherita'), me.head), rate(id, dish('margherita'), me.head)])
    expect(both.map((x) => x.status).sort()).toEqual([201, 409])
    // The second half was eaten too.
    expect((await rate(id, dish('funghi'), me.head, { comment: '  ' })).json).toMatchObject({ rating: 4, comment: null, authorName: 'Lina', status: 'PENDING' })
    const early = await eaten(me.id, [line(dish('cola'))], { status: 'PREPARING' }), wrong = await Promise.all([rate(id, dish('cola'), other.head), rate(early, dish('cola'), me.head), rate(id, newId(), me.head), rate(newId(), dish('cola'), me.head)])
    expect(wrong.map((x) => x.code)).toEqual(Array(4).fill('REVIEW_NOT_ALLOWED'))
    expect([(await rate(id, dish('cola'), me.head, { rating: 6 })).status, (await rate(id, dish('cola'), {})).status]).toEqual([422, 401])
  })
  it('nobody reads it before the staff publish it, and only then it counts for the stars', async () => {
    await r.prisma.review.deleteMany()
    const stars = async () => { const p = await r.prisma.product.findUniqueOrThrow({ where: { id: dish('funghi') } }); return [p.ratingAverage?.toNumber() ?? null, p.ratingCount] }
    const ids: string[] = []
    for (const rating of [5, 4, 4]) { const me = await signedIn('Omar Example'); ids.push((await rate(await eaten(me.id, [line(dish('funghi'))]), dish('funghi'), me.head, { rating, comment: 'Good' })).json.id) }
    expect([await read(), await stars()]).toEqual([[], [null, 0]])
    // At the same moment: both count.
    expect((await Promise.all(ids.map((id) => set(id, 'PUBLISHED')))).map((x) => x.status)).toEqual([200, 200, 200])
    expect([(await read()).map((x) => [x.id, x.authorName]), await stars()]).toEqual([ids.toReversed().map((id) => [id, 'Omar']), [4.3, 3]])
    await set(need(ids[0]), 'HIDDEN')
    const waits = await signedIn('Rami Example'), id = (await rate(await eaten(waits.id, [line(dish('cola'))]), dish('cola'), waits.head)).json.id
    const staff = async (query = '', by = manager) => (await r.ask<Page<Review & { productName: string; orderNumber: string }>>('GET', `/staff/reviews${query}`, undefined, by)).json
    const all = await staff(), first = await staff('?limit=2'), rest = await staff(`?limit=2&cursor=${first.nextCursor}`), order = [id, ids[2], ids[1], ids[0]]
    expect([all.items.map((x) => x.id), all.items[0]?.productName, [...first.items, ...rest.items].map((x) => x.id), rest.nextCursor]).toEqual([order, 'cola', order, null])
    expect([(await staff('?status=HIDDEN')).items.map((x) => x.id), (await staff('', elsewhere)).items, (await r.ask('GET', '/staff/reviews?cursor=x', undefined, manager)).status]).toEqual([[ids[0]], [], 422])
    expect([(await read()).length, await stars()]).toEqual([2, [4, 2]])
    expect([(await set(need(ids[0]), 'PUBLISHED', elsewhere)).status, (await set(newId(), 'HIDDEN')).status, (await r.ask('GET', '/products/nothing/reviews')).status]).toEqual([404, 404, 404])
  })
})

describe('questions and complaints', () => {
  const send = (body: object, head: Head) => r.ask<Ticket>('POST', '/support/tickets', { contact: 'lina@example.com', subject: 'Cold', message: 'It came cold', ...body }, head), list = async (by: Head) => (await r.ask<Page<Ticket>>('GET', '/staff/tickets', undefined, by)).json.items.map((t) => t.id)
  it('about an order go to its branch, others to whoever works in all of them', async () => {
    const me = await signedIn(), id = await eaten(me.id, [line(dish('cola'))]), about = await send({ orderId: id }, me.head), open = await send({ contact: '+961 00 000 009' }, me.head)
    expect([about.status, about.json.status, open.status]).toEqual([201, 'OPEN', 201])
    const seen = (await r.ask<Page<object>>('GET', '/staff/tickets', undefined, boss)).json.items, { orderNumber } = await r.prisma.order.findUniqueOrThrow({ where: { id } })
    expect(seen).toMatchObject([{ contact: '+96100000009', orderNumber: null }, { contact: 'lina@example.com', customerName: 'Lina Example', orderNumber: String(orderNumber), reply: null, repliedAt: null }])
    // Whoever wrote it gets their own words back, nothing else.
    expect(Object.keys(about.json).sort()).toEqual(['createdAt', 'id', 'message', 'status', 'subject'])
    expect([await list(boss), await list(manager), await list(elsewhere)]).toEqual([[open.json.id, about.json.id], [about.json.id], []])
    const other = await signedIn()
    expect([fields(await send({ orderId: id }, other.head)), fields(await send({ contact: 'call me' }, me.head)), fields(await send({ message: ' ' }, me.head)), (await send({}, {})).status]).toEqual([[422, 'unknown'], [422, 'format'], [422, 'required'], 401])
  })
  it('a guest without an account can ask about their own order', async () => {
    const token = newToken(), cart = await r.prisma.cart.create({ data: { id: newId(), branchId: r.A, guestTokenHash: sha256(token) } }), id = await order(r, r.A, { cartId: cart.id })
    expect([(await send({ orderId: id }, { 'x-guest-token': token })).status, (await r.prisma.supportTicket.findFirstOrThrow({ where: { orderId: id } })).userId]).toEqual([201, null])
  })
  it('the answer goes by email, and only there', async () => {
    const me = await signedIn(), a = (await send({ contact: 'Omar@Example.com' }, me.head)).json.id, b = (await send({ contact: '+96100000009' }, me.head)).json.id, set = (id: string, body: object, by = boss) => r.ask<Ticket>('PATCH', `/staff/tickets/${id}`, body, by)
    expect((await set(a, { status: 'RESOLVED', reply: 'We are sorry.' })).json).toMatchObject({ status: 'RESOLVED', reply: 'We are sorry.', repliedAt: expect.any(String) as string })
    await vi.waitFor(() => expect(r.letters.find((l) => l.to === 'omar@example.com')?.en).toContain('We are sorry.'), 5_000)
    const at = async (id: string) => (await r.prisma.supportTicket.findUniqueOrThrow({ where: { id } })).resolvedAt
    expect(await at(a)).not.toBeNull()
    expect(await r.prisma.supportTicket.findUniqueOrThrow({ where: { id: a } })).toMatchObject({ reply: 'We are sorry.', repliedAt: expect.any(Date) as Date })
    expect([fields(await set(b, { status: 'RESOLVED', reply: 'Hello' })), await at(b), (await set(a, { status: 'OPEN' })).status, await at(a), (await set(a, { status: 'CLOSED' }, manager)).status]).toEqual([[422, 'noEmail'], null, 200, null, 404])
    // Those that still wait and those that are over are two lists.
    const both = async () => Promise.all([true, false].map(async (open) => (await r.ask<Page<Ticket>>('GET', `/staff/tickets?limit=100&open=${open}`, undefined, boss)).json.items.map((t) => t.id).filter((id) => id === a || id === b)))
    expect(await both()).toEqual([[b, a], []])
    await set(a, { status: 'RESOLVED' }); await set(b, { status: 'IN_PROGRESS' })
    expect(await both()).toEqual([[b], [a]])
    // The log says that somebody answered, not what.
    expect(JSON.stringify(await r.prisma.auditLog.findMany({ where: { action: 'ticket.changed' } }))).not.toContain('sorry')
  })
})

describe('messages in the app', () => {
  const inbox = async (head: Head) => (await r.ask<Page<Message>>('GET', '/me/notifications', undefined, head)).json.items
  const staff = (path: string, body?: object) => r.ask('POST', path, body, { ...manager, 'idempotency-key': randomUUID() })
  it('one for each step, in the language of the person, and none twice', async () => {
    const me = await signedIn(), id = await eaten(me.id, [line(dish('cola'))], { status: 'PENDING' })
    await r.prisma.user.update({ where: { id: me.id }, data: { locale: 'ar' } })
    expect((await staff(`/staff/orders/${id}/accept`, { prepMinutes: 10 })).status).toBe(200)
    await vi.waitFor(async () => expect((await inbox(me.head)).map((x) => [x.type, x.title])).toEqual([['order.CONFIRMED', 'نحضّر طلبك الآن']]), 5_000)
    // A tap opens this order.
    expect((await inbox(me.head))[0]?.orderId).toBe(id)
    // The same event again, as after a worker that died.
    const event = await r.prisma.outboxEvent.findFirstOrThrow({ where: { type: 'order.updated', aggregateId: id } })
    await r.prisma.outboxEvent.create({ data: { id: newId(), type: event.type, aggregateId: id, payload: event.payload as object } })
    await vi.waitFor(async () => expect(await r.prisma.outboxEvent.count({ where: { aggregateId: id, publishedAt: null } })).toBe(0), 15_000)
    expect(await inbox(me.head)).toHaveLength(1)
  })
  it('a step that comes late is not told after a newer one', async () => {
    const me = await signedIn(), step = async (id: string, status: string) => r.prisma.outboxEvent.create({ data: { id: newId(), type: 'order.updated', aggregateId: id, payload: { data: { orderId: id, status } } } })
    const over = await eaten(me.id, [line(dish('cola'))]), baking = await eaten(me.id, [line(dish('cola'))], { status: 'PREPARING' }), gone = await eaten(me.id, [line(dish('cola'))], { status: 'REFUNDED' })
    for (const [id, status] of [[over, 'CONFIRMED'], [over, 'READY'], [over, 'DELIVERED'], [baking, 'CONFIRMED'], [gone, 'CANCELLED']] as const) await step(id, status)
    await vi.waitFor(async () => expect(await r.prisma.outboxEvent.count({ where: { aggregateId: { in: [over, baking, gone] }, publishedAt: null } })).toBe(0), 9_000)
    expect((await inbox(me.head)).map((x) => [x.type, x.orderId]).sort()).toEqual([['order.CANCELLED', gone], ['order.CONFIRMED', baking], ['order.DELIVERED', over]].sort())
  })
  it('are read by the person they are for', async () => {
    const me = await signedIn(), other = await signedIn(), id = await eaten(me.id, [line(dish('cola'))], { status: 'PENDING' })
    await staff(`/staff/orders/${id}/reject`, { reason: 'No dough' })
    const [m] = await vi.waitFor(async () => { const all = await inbox(me.head); expect(all).toHaveLength(1); return all }, 5_000), ids = [need(m).id], read = (head: Head) => r.ask('POST', '/me/notifications/read', { ids }, head)
    expect([m?.type, m?.readAt, (await read(other.head)).status, (await inbox(me.head))[0]?.readAt, (await read(me.head)).status, typeof (await inbox(me.head))[0]?.readAt]).toEqual(['order.REJECTED', null, 204, null, 204, 'string'])
  })
})

describe('customers for the staff', () => {
  type Customer = { id: string; fullName: string | null; phoneMasked: string; orderCount: number; lastOrderAt: string | null }
  const list = async (by: Head, query = '') => (await r.ask<Page<Customer>>('GET', `/staff/customers${query}`, undefined, by)).json
  it('with a number that cannot be called, and only the orders of the own branches', async () => {
    const a = await signedIn('Ana Example'), b = await signedIn('Ben Example'), phone = (await r.prisma.user.findUniqueOrThrow({ where: { id: a.id } })).phone ?? ''
    await eaten(a.id, [line(dish('cola'))]); await eaten(a.id, [line(dish('cola'))], {}, r.B); await eaten(a.id, [line(dish('cola'))], { status: 'CANCELLED' })
    const all = await list(boss, '?limit=100'), of = (page: Page<Customer>, id: string) => page.items.find((c) => c.id === id)
    expect([of(all, b.id), of(all, a.id)]).toMatchObject([{ fullName: 'Ben Example', orderCount: 0, lastOrderAt: null }, { fullName: 'Ana Example', orderCount: 2, lastOrderAt: expect.any(String) as string }])
    expect([JSON.stringify(all).includes(phone), of(all, a.id)?.phoneMasked]).toEqual([false, `${phone.slice(0, 4)}${'•'.repeat(phone.length - 6)}${phone.slice(-2)}`])
    const there = await list(elsewhere, '?limit=100')
    expect(there.items.map((c) => [c.id, c.orderCount])).toEqual([[a.id, 1]])
    const one = await list(boss, '?limit=1'), two = await list(boss, `?limit=1&cursor=${one.nextCursor}`)
    expect([one.items[0]?.id, two.items[0]?.id]).toEqual([b.id, a.id])
    expect((await r.ask('GET', '/staff/customers', undefined, await r.cookie((await r.staff('chef', r.A)).id))).status).toBe(403)
  })
})
