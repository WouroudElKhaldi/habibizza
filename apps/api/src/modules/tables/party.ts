import type { Database, Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import type { OrderStatus, PaymentMethod } from '../../generated/prisma/enums.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import type { Baskets } from '../cart/baskets.ts'
import { taxInside } from '../orders/adjust.rules.ts'
import { nameOfDish, nameOfDishAr, parts, shown } from '../orders/view.ts'
import { isOpen, isPaid, isWrong } from '../payments/payments.rules.ts'
import { bill, holds, newShare, type Ask, type Round, type Share } from './tables.rules.ts'

// The party at a table and its bill, for the guests and for the staff.

/** A share keeps its dishes this long (BR-45). Whoever asked for cash waits for a person, so that takes longer. */
export const SHARE_MINUTES = 10, CASH_MINUTES = 30
export const inMinutes = (n: number) => new Date(Date.now() + n * 60_000)
/** What the party owes. A round that nobody has approved yet is not on the bill: it may still be refused. */
const onBill: OrderStatus[] = ['CONFIRMED', 'PREPARING', 'READY', 'DELIVERED']
const slow: readonly PaymentMethod[] = ['WHISH', 'ONLINE_CARD']

/** The party, held until the transaction ends. Always first: then its basket, its parts of the bill, its orders. */
export async function lockParty(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM table_sessions WHERE id = ${id}::uuid FOR UPDATE`
  const s = await tx.tableSession.findUnique({ where: { id }, include: { table: { include: { branch: true } }, guests: { where: { leftAt: null } } } })
  if (!s) throw new DomainError('NOT_FOUND')
  return s
}
export const mustBeOpen = (s: { status: string }) => { if (s.status === 'CLOSED') throw new DomainError('SESSION_CLOSED') }
/** Everybody at the table and the staff load it again. */
export async function changed(db: Database, id: string) {
  const s = await db.q.tableSession.update({ where: { id }, data: { version: { increment: 1 } }, select: { version: true, status: true, table: { select: { id: true, branchId: true } } } })
  await emit(db, { type: 'table.updated', about: id, data: { sessionId: id, tableId: s.table.id, status: s.status, version: s.version }, live: [`table:${id}`, `branch:${s.table.branchId}`] })
}

const shareParts = { items: true, payments: { orderBy: { id: 'desc' } } } satisfies Prisma.BillShareInclude
type ShareRow = Prisma.BillShareGetPayload<{ include: typeof shareParts }>
const shareFacts = (s: ShareRow): Share => ({ id: s.id, guestId: s.guestId, mode: s.mode, status: s.status, lockedUntil: s.lockedUntil, items: s.items, paymentPending: s.payments.some((p) => isWrong(p) || (isOpen(p.status) && slow.includes(p.method))) })
/** Waiting does not help here, so it is not called SHARE_LOCKED. */
export const noWrongAmount = (shares: readonly { status: string; payments: readonly { failureCode: string | null }[] }[]) => { if (shares.some((s) => s.status !== 'PAID' && s.payments.some(isWrong))) throw new DomainError('WRONG_AMOUNT') }
/** Money that came too late and went back by itself was never the money of this part, so it does not count. */
const wentBack = (s: ShareRow) => s.payments.reduce((n, p) => (isPaid(p.status) ? n + p.refundedMinor : n), 0n)
export const shownShare = (s: ShareRow) => ({
  id: s.id, label: s.label, mode: s.mode, status: s.status, amountMinor: Number(s.amountMinor), tipMinor: Number(s.tipMinor), refundedMinor: Number(wentBack(s)), guestId: s.guestId, method: s.payments[0]?.method ?? null, expiresAt: s.lockedUntil?.toISOString() ?? null,
  items: s.items.map((i) => ({ orderItemId: i.orderItemId, allocatedMinor: Number(i.allocatedMinor) })),
})

const sharesOnBill = { where: { status: { not: 'CANCELLED' } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: shareParts } satisfies Prisma.TableSession$sharesArgs
type Billed = Prisma.OrderGetPayload<{ include: { items: true; adjustments: { select: { type: true; orderItemId: true; amountMinor: true } } } }>
/** The rounds and the parts of the bill as the rules see them. */
export async function money(db: Database, sessionId: string) {
  const orders = await db.q.order.findMany({ where: { tableSessionId: sessionId, status: { in: onBill } }, orderBy: { roundNumber: 'asc' }, include: { items: { orderBy: { position: 'asc' } }, adjustments: true } })
  const rows = await db.q.billShare.findMany({ ...sharesOnBill, where: { sessionId, ...sharesOnBill.where } })
  return counted(orders, rows, await currencyOf(db))
}
const currencyOf = async (db: Database) => (await db.q.restaurant.findFirstOrThrow({ select: { currency: true } })).currency
function counted(orders: Billed[], rows: ShareRow[], currency: string) {
  const rounds = orders.map((o): Round => ({
    totalMinor: o.totalMinor, adjustedMinor: o.adjustments.reduce((a, x) => a + x.amountMinor, 0n),
    // Nobody pays for a gift either.
    dishes: o.items.map((i) => ({ id: i.id, lineTotalMinor: i.lineTotalMinor, voided: o.adjustments.some((a) => a.type !== 'DISCOUNT' && a.orderItemId === i.id) })),
  }))
  return { orders, rounds, rows, shares: rows.map(shareFacts), currency }
}
export const shownBill = async (db: Database, sessionId: string) => billOf(await money(db, sessionId))
function billOf({ orders, rounds, rows, shares, currency }: ReturnType<typeof counted>) {
  const b = bill(rounds, shares, new Date()), dishes = new Map(b.dishes.map((d) => [d.id, d]))
  const sum = (k: 'subtotalMinor' | 'discountMinor' | 'deliveryFeeMinor' | 'serviceChargeMinor' | 'taxMinor') => Number(orders.reduce((a, o) => a + o[k], 0n))
  return {
    currency, paidMinor: Number(b.paidMinor), reservedMinor: Number(b.reservedMinor), remainingMinor: Number(b.remainingMinor), adjustmentsMinor: Number(rounds.reduce((a, r) => a + r.adjustedMinor, 0n)),
    // The price of a dish on the bill holds its part of tax, service and discount, so that the parts add up (BR-44).
    items: orders.flatMap((o) => o.items.flatMap((i) => {
      // A dish that was taken off is gone, a gift stays on the bill for nothing.
      const gift = o.adjustments.some((a) => a.type === 'COMP' && a.orderItemId === i.id) && !o.adjustments.some((a) => a.type === 'VOID' && a.orderItemId === i.id), d = dishes.get(i.id) ?? (gift ? { dueMinor: 0n, coveredMinor: 0n, paidMinor: 0n } : undefined)
      return d ? [{ orderItemId: i.id, name: nameOfDish(i), nameAr: nameOfDishAr(i), variantName: i.variantName, variantNameAr: i.variantNameAr, guestId: i.tableGuestId, guestName: i.guestName, lineTotalMinor: Number(d.dueMinor), coveredMinor: Number(d.coveredMinor), paidMinor: Number(d.paidMinor) }] : []
    })),
    totals: { subtotalMinor: sum('subtotalMinor'), discountMinor: sum('discountMinor'), deliveryFeeMinor: sum('deliveryFeeMinor'), serviceChargeMinor: sum('serviceChargeMinor'), taxMinor: sum('taxMinor'), taxIncludedMinor: Number(orders.reduce((a, o) => a + taxInside(o), 0n)), tipMinor: Number(rows.reduce((a, s) => a + s.tipMinor, 0n)), totalMinor: Number(b.dueMinor), currency },
    shares: rows.map(shownShare),
  }
}

/** `guestId`: who looks. The staff are nobody at the table. */
export async function shownParty(db: Database, baskets: Baskets, id: string, guestId?: string) {
  const [party] = await shownParties(db, baskets, { id }, guestId)
  if (!party) throw new DomainError('NOT_FOUND')
  return party
}
/** Read together, so that a full restaurant takes no more questions to the database than one table. Only baskets are priced one by one. */
export async function shownParties(db: Database, baskets: Baskets, where: Prisma.TableSessionWhereInput, guestId?: string) {
  const all = await db.q.tableSession.findMany({ where, orderBy: [{ openedAt: 'asc' }, { id: 'asc' }], include: { table: { include: { branch: { select: { name: true, nameAr: true } } } }, guests: { where: { leftAt: null }, orderBy: { colorIndex: 'asc' } }, carts: { where: { status: 'ACTIVE' }, take: 1, select: { id: true } }, orders: { orderBy: { roundNumber: 'asc' }, include: parts }, shares: sharesOnBill } }), currency = await currencyOf(db)
  return Promise.all(all.map(async (s) => ({
    id: s.id, tableId: s.tableId, tableNumber: s.table.number, branchId: s.table.branchId, branchName: s.table.branch.name, branchNameAr: s.table.branch.nameAr, status: s.status, joinCode: s.joinCode, approved: s.approvedAt !== null,
    openedAt: s.openedAt.toISOString(), closedAt: s.closedAt?.toISOString() ?? null,
    guests: s.guests.map((g) => ({ id: g.id, displayName: g.displayName, colorIndex: g.colorIndex, isMe: g.id === guestId, byStaff: g.byStaff })),
    cart: s.carts[0] ? await baskets.shown(s.carts[0].id) : null, rounds: s.orders.map((o) => shown(o)), bill: billOf(counted(s.orders.filter((o) => onBill.includes(o.status)), s.shares, currency)),
  })))
}

/** A part of the bill that can still be changed: not paid, and not being paid on the phone at this moment. Call it with the party locked. With `guestId` only their own. */
export async function openShare(tx: Tx, sessionId: string, id: string, guestId?: string) {
  await lockShares(tx, sessionId)
  const s = await tx.billShare.findFirst({ where: { id, sessionId, ...(guestId === undefined ? {} : { guestId }) }, include: { payments: true } })
  if (!s) throw new DomainError('NOT_FOUND')
  noWrongAmount([s])
  if (s.status === 'PAID' || s.payments.some((p) => isOpen(p.status) && p.nextCheckAt)) throw new DomainError('SHARE_LOCKED')
  return s
}
/** Giving it up twice is no mistake. */
export async function giveUpShare(db: Database, s: { id: string; sessionId: string; status: string }) {
  if (s.status === 'CANCELLED') return
  await dropShares(db.q, [s.id])
  await changed(db, s.sessionId)
}
/** Gives the dishes free again. A payment that nobody has taken yet goes with it. Only for shares that no payment company is working on. */
export async function dropShares(tx: Tx, ids: string[]) {
  if (!ids.length) return
  await tx.payment.updateMany({ where: { billShareId: { in: ids }, status: { in: ['PENDING', 'REQUIRES_ACTION'] } }, data: { status: 'CANCELLED', nextCheckAt: null } })
  await tx.billShare.updateMany({ where: { id: { in: ids } }, data: { status: 'CANCELLED', lockedUntil: null } })
  await tx.serviceRequest.updateMany({ where: { shareId: { in: ids }, status: { not: 'DONE' } }, data: { status: 'DONE', handledAt: new Date() } })
}
export const lockShares = (tx: Tx, sessionId: string) => tx.$queryRaw`SELECT id FROM bill_shares WHERE session_id = ${sessionId}::uuid AND status IN ('DRAFT', 'LOCKED') ORDER BY id FOR UPDATE`

export type ShareInput = Omit<Ask, 'guestId' | 'amountMinor'> & { guestId?: string; amountMinor?: number }
/** Call it with the party locked. */
export async function addShare(db: Database, sessionId: string, { guestId: _, amountMinor, ...ask }: ShareInput, guest: { id: string; displayName: string } | undefined) {
  const tx = db.q, id = newId()
  await lockShares(tx, sessionId)
  const { rounds, shares, rows, currency } = await money(db, sessionId)
  if (guest) noWrongAmount(rows.filter((s) => s.guestId === guest.id))
  const made = newShare(rounds, shares, { ...ask, guestId: guest?.id ?? null, ...(amountMinor === undefined ? {} : { amountMinor: BigInt(amountMinor) }) }, new Date())
  await dropShares(tx, made.cancel)
  await tx.billShare.create({ data: { id, sessionId, guestId: guest?.id ?? null, label: guest?.displayName ?? 'Table', mode: ask.mode, status: 'LOCKED', amountMinor: made.amountMinor, currency, lockedUntil: inMinutes(SHARE_MINUTES), items: { create: made.items } } })
  await tx.tableSession.update({ where: { id: sessionId }, data: { status: 'BILLING', splitMode: ask.mode } })
  await changed(db, sessionId)
  return shownShare(await tx.billShare.findUniqueOrThrow({ where: { id }, include: shareParts }))
}
/** Still this guest's to pay? Also after its time, as long as nobody else took the dishes. */
export async function stillFree(db: Database, sessionId: string, shareId: string) {
  const now = new Date(), { rounds, shares } = await money(db, sessionId), s = shares.find((x) => x.id === shareId)
  if (!s) return false
  if (holds(s, now)) return true
  const { dishes } = bill(rounds, shares, now)
  return s.items.every((i) => { const d = dishes.find((x) => x.id === i.orderItemId); return d !== undefined && i.allocatedMinor <= d.dueMinor - d.coveredMinor })
}
export const requestShown = (r: Prisma.ServiceRequestGetPayload<{ include: { session: { select: { table: { select: { number: true } } } }; guest: { select: { displayName: true } } } }>) => ({ id: r.id, sessionId: r.sessionId, guestName: r.guest?.displayName ?? null, tableNumber: r.session.table.number, type: r.type, status: r.status, note: r.note, createdAt: r.createdAt.toISOString(), shareId: r.shareId })
export const withTable = { session: { select: { table: { select: { number: true, branchId: true } } } }, guest: { select: { displayName: true } } } satisfies Prisma.ServiceRequestInclude
