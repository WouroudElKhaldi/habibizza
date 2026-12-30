import type { Database, Tx } from './database.ts'
import { Prisma } from './generated/prisma/client.ts'

/** For how many days. The reasons stand in docs/05-security/data-protection.md; change both together. */
export const KEEP = { codes: 1, positions: 1, guestNames: 30, events: 30, sessions: 90, orders: 365, messages: 365, tickets: 365 } as const

/** The person goes, the accounts stay: numbers, dishes, sums and tax are not touched. Dishes first, so that a stop in the middle is finished the next time. */
export async function blankOrders(db: Tx, where: Prisma.OrderWhereInput) {
  await db.orderItem.updateMany({ where: { order: where, OR: [{ note: { not: null } }, { guestName: { not: null } }] }, data: { note: null, guestName: null } })
  await db.delivery.updateMany({ where: { order: where }, data: { lastLatitude: null, lastLongitude: null, locatedAt: null } })
  await db.order.updateMany({ where, data: { contactName: null, contactPhone: null, contactEmail: null, deliveryAddress: Prisma.DbNull, deliveryNote: null, trackingTokenHash: null, anonymizedAt: new Date() } })
}
/** Names at a table differ from each other, so each guest keeps a sign. Nothing that this has done already is touched again. */
export async function blankGuests(db: Tx, which: Prisma.Sql) {
  const mine = Prisma.sql`SELECT g.id FROM table_guests g JOIN table_sessions s ON s.id = g.session_id WHERE ${which} AND g.display_name !~ '^Guest [0-9a-f]{6}$'`
  await db.$executeRaw`UPDATE order_items SET guest_name = 'Guest', note = NULL WHERE table_guest_id IN (${mine})`
  await db.$executeRaw`UPDATE bill_shares SET label = 'Guest' WHERE guest_id IN (${mine})`
  await db.$executeRaw`UPDATE service_requests SET note = NULL WHERE guest_id IN (${mine})`
  await db.$executeRaw`UPDATE table_guests SET display_name = 'Guest ' || right(id::text, 6) WHERE id IN (${mine})`
}

/** Removes what has done its work or is too old. Jobs that gave up stay. The worker calls it every hour. */
export async function tidy({ apart: db }: Pick<Database, 'apart'>) {
  const before = (days: number) => new Date(Date.now() - days * 86_400_000)
  await db.$executeRaw`DELETE FROM rate_limits WHERE expires_at < now()`
  await db.$executeRaw`DELETE FROM idempotency_keys WHERE expires_at < now()`
  await db.verificationCode.deleteMany({ where: { createdAt: { lt: before(KEEP.codes) } } })
  await db.$executeRaw`DELETE FROM sessions WHERE least(coalesce(revoked_at, expires_at), expires_at) < ${before(KEEP.sessions)}`
  await db.outboxEvent.deleteMany({ where: { publishedAt: { lt: before(KEEP.events) } } })
  await db.notification.deleteMany({ where: { createdAt: { lt: before(KEEP.messages) } } })
  await db.supportTicket.deleteMany({ where: { resolvedAt: { lt: before(KEEP.tickets) } } })
  await db.delivery.updateMany({ where: { locatedAt: { lt: before(KEEP.positions) } }, data: { lastLatitude: null, lastLongitude: null, locatedAt: null } })
  await blankGuests(db, Prisma.sql`s.closed_at < ${before(KEEP.guestNames)}`)
  await blankOrders(db, { anonymizedAt: null, createdAt: { lt: before(KEEP.orders) } })
}
