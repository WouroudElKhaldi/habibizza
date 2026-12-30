import { Client } from 'pg'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { makeAccess, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { KEEP, tidy } from '../../src/retention.ts'
import { order } from '../money/order.ts'
import { PASSWORD, restaurant } from './people.ts'

let r: Awaited<ReturnType<typeof restaurant>>, dish = '', plain: Client
beforeAll(async () => {
  r = await restaurant('base_retention'); dish = newId()
  plain = new Client({ connectionString: r.url }); await plain.connect()
  await r.prisma.product.create({ data: { id: dish, slug: 'margherita', name: 'Margherita', description: 'x', allergens: [], variants: { create: { id: newId(), code: 'one', name: 'One', priceMinor: 900n, isDefault: true } } } })
})
beforeEach(() => r.calm())
afterAll(async () => { await plain.end(); await r.app.close() })

/** In every text that a person can leave with us. */
const MARK = 'zorgblatt'
const ago = (days: number) => new Date(Date.now() - days * 86_400_000)
const line = (more: object = {}) => ({ id: newId(), productId: dish, productName: 'Margherita', variantName: 'One', allergens: [], isHalal: true, containsHaram: [], removedNames: [], removedNamesAr: [], basePriceMinor: 1_650n, unitPriceMinor: 1_650n, quantity: 1, lineTotalMinor: 1_650n, position: 0, note: `no onions, ${MARK}`, ...more })
/** All tables, also those that somebody adds later: which of them still hold this text? */
async function where(text: string) {
  const tables = await r.prisma.$queryRaw<{ name: string }[]>`SELECT tablename::text AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1`, found: string[] = []
  // The names come from the database itself.
  for (const { name } of tables) if ((await plain.query(`SELECT 1 FROM ${plain.escapeIdentifier(name)} t WHERE t::text ILIKE $1 LIMIT 1`, [`%${text}%`])).rowCount) found.push(name)
  return found
}
/** Ordered, ate at a table, wrote and rated. */
async function person(more: object = {}, days = 0) {
  const { id, email } = await r.customer(), session = newId(), phone = `+96171${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`, createdAt = ago(days), own = { userId: id }
  await r.prisma.user.update({ where: { id }, data: { fullName: `Lina ${MARK}`, phone } })
  await r.prisma.session.create({ data: { id: session, userId: id, refreshTokenHash: sha256(newToken()), expiresAt: new Date(Date.now() + 9e6), deviceLabel: `Phone of ${MARK}` } })
  await r.prisma.address.create({ data: { id: newId(), ...own, label: 'Home', line1: `${MARK} street`, area: 'Mina', city: 'Tripoli', countryCode: 'LB', latitude: 34.4, longitude: 35.8 } })
  const delivered = await order(r, r.A, { ...own, status: 'DELIVERED', fulfilment: 'DELIVERY', paymentMethod: 'CASH_ON_DELIVERY', createdAt, contactName: `Lina ${MARK}`, contactPhone: phone, contactEmail: email, deliveryNote: `ask for ${MARK}`, deliveryAddress: { line1: `${MARK} street` }, trackingTokenHash: sha256(newToken()), items: { create: line() }, delivery: { create: { id: newId(), status: 'DELIVERED', lastLatitude: 34.4, lastLongitude: 35.8, locatedAt: createdAt } }, ...more })
  const table = await r.prisma.diningTable.create({ data: { id: newId(), branchId: r.A, number: newId().slice(-6), seats: 4, qrToken: newToken() } }), guest = newId(), other = newId()
  const party = await r.prisma.tableSession.create({ data: { id: newId(), tableId: table.id, status: 'CLOSED', joinCode: '1234', openedAt: createdAt, closedAt: createdAt, guests: { create: [{ id: guest, ...own, displayName: `Lina ${MARK}`, colorIndex: 0, tokenHash: sha256(newToken()) }, { id: other, displayName: 'Karim', colorIndex: 1, tokenHash: sha256(newToken()) }] } } })
  const round = await order(r, r.A, { status: 'DELIVERED', fulfilment: 'DINE_IN', paymentMethod: null, tableSessionId: party.id, roundNumber: 1, contactName: null, contactPhone: null, createdAt, items: { create: [line({ tableGuestId: guest, guestName: `Lina ${MARK}` }), line({ tableGuestId: other, guestName: 'Karim', note: 'well done', position: 1 })] } })
  await r.prisma.billShare.create({ data: { id: newId(), sessionId: party.id, guestId: guest, label: `Lina ${MARK}`, mode: 'FULL', status: 'CANCELLED', amountMinor: 1_650n, currency: 'USD' } })
  await r.prisma.serviceRequest.create({ data: { id: newId(), sessionId: party.id, guestId: guest, type: 'CALL_WAITER', note: `for ${MARK}` } })
  const ticket = (data: object) => r.prisma.supportTicket.create({ data: { id: newId(), contact: email, subject: `From ${MARK}`, message: `Hello, ${MARK}`, reply: `Dear ${MARK}`, status: 'RESOLVED', createdAt, repliedAt: createdAt, resolvedAt: createdAt, ...data } })
  await ticket({ ...own }); await ticket({ orderId: delivered, contact: phone }); await ticket({})
  await r.prisma.review.create({ data: { id: newId(), ...own, productId: dish, orderId: delivered, rating: 5, comment: `Greetings from ${MARK}` } })
  return { id, email, phone, delivered, round, guest, other, remove: () => r.ask('DELETE', '/me', { password: PASSWORD }, { authorization: `Bearer ${makeAccess(r.keys, id, session)}` }) }
}

it('a deleted account leaves its name, address, email and number nowhere, and the sums stay', async () => {
  const p = await person()
  expect((await where(MARK)).length).toBeGreaterThan(8)
  expect((await p.remove()).status).toBe(200)
  for (const text of [MARK, p.email, p.phone]) expect([text, await where(text)]).toEqual([text, []])
  const o = await r.prisma.order.findUniqueOrThrow({ where: { id: p.delivered }, include: { items: true, delivery: true, reviews: true } })
  expect(o).toMatchObject({ totalMinor: 1_650n, userId: p.id, items: [{ productName: 'Margherita', lineTotalMinor: 1_650n, note: null }], delivery: { lastLatitude: null, locatedAt: null }, reviews: [{ rating: 5, comment: null }] })
  // Somebody else at the same table keeps what is theirs.
  expect(await r.prisma.orderItem.findMany({ where: { orderId: p.round }, orderBy: { position: 'asc' }, select: { guestName: true, note: true } })).toEqual([{ guestName: 'Guest', note: null }, { guestName: 'Karim', note: 'well done' }])
})
it('an order that was paid back is over too', async () => { const p = await person({ status: 'REFUNDED' }); expect((await p.remove()).status).toBe(200) })

it('what is too old goes by itself, one day earlier it is still there', async () => {
  const look = async (p: Awaited<ReturnType<typeof person>>) => ({
    order: (await r.prisma.order.findUniqueOrThrow({ where: { id: p.delivered } })).contactName, note: (await r.prisma.orderItem.findFirstOrThrow({ where: { orderId: p.delivered } })).note,
    rider: (await r.prisma.delivery.findUniqueOrThrow({ where: { orderId: p.delivered } })).lastLatitude, guest: (await r.prisma.tableGuest.findUniqueOrThrow({ where: { id: p.other } })).displayName, tickets: await r.prisma.supportTicket.count({ where: { userId: p.id } }),
  })
  const [now, month, almost, year] = [await person(), await person({}, KEEP.guestNames + 1), await person({}, KEEP.orders - 1), await person({}, KEEP.orders + 1)]
  await tidy(r.db); await tidy(r.db)
  const name = `Lina ${MARK}`, note = `no onions, ${MARK}`, blank = expect.stringMatching(/^Guest [0-9a-f]{6}$/) as string
  expect(await look(now)).toMatchObject({ order: name, note, guest: 'Karim', tickets: 1 })
  expect((await look(now)).rider).not.toBeNull()
  expect(await look(month)).toEqual({ order: name, note, rider: null, guest: blank, tickets: 1 })
  expect(await look(almost)).toEqual({ order: name, note, rider: null, guest: blank, tickets: 1 })
  expect(await look(year)).toEqual({ order: null, note: null, rider: null, guest: blank, tickets: 0 })
  // The person still has an account, and the accounts still have the order.
  expect(await r.prisma.order.findUniqueOrThrow({ where: { id: year.delivered } })).toMatchObject({ userId: year.id, totalMinor: 1_650n, anonymizedAt: expect.any(Date) as Date })
  expect((await r.prisma.user.findUniqueOrThrow({ where: { id: year.id } })).fullName).toBe(name)
})
