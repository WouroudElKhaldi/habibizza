import { record } from '../../audit.ts'
import type { Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { AdjustmentType } from '../../generated/prisma/enums.ts'
import { newId } from '../../ids.ts'
import { wrong } from '../../text.ts'
import { me, mustBeIn } from '../access/access.ts'
import type { Books } from '../payments/books.ts'
import { isOpen, isPaid, isWrong } from '../payments/payments.rules.ts'
import { isCash } from '../payments/ways.ts'
import { changed, dropShares, lockParty, lockShares, money, mustBeOpen, noWrongAmount } from '../tables/party.ts'
import { holds, mayTakeOff, type Round, type Share } from '../tables/tables.rules.ts'
import { dueOf, overpaidBy, termsOf, worthOf } from './adjust.rules.ts'
import { endOrder, type Ending } from './end.ts'
import { lockOrder, moveOrder, showStage, tell } from './move.ts'
import { followDishes, type Actor } from './orders.rules.ts'
import { putBack } from './stock.ts'

/** Before a round costs less: nobody pays the price of before. Call it with the party and its parts locked. */
async function freeShares(tx: Tx, { shares, rows }: Awaited<ReturnType<typeof money>>, dishes: readonly { id: string }[], now: Date) {
  const about = (s: Pick<Share, 'items'>) => s.items.some((x) => dishes.some((i) => i.id === x.orderItemId)), unpaid = shares.filter((s) => s.status !== 'PAID' && about(s))
  noWrongAmount(rows.filter(about))
  if (unpaid.some((s) => holds(s, now))) throw new DomainError('SHARE_LOCKED')
  // Their time is over. Money that still comes for them goes back.
  await dropShares(tx, unpaid.map((s) => s.id))
}
/** What guests have paid too much, asked back from each payment. A cancelled round costs nothing, so everything that was paid for it. */
async function backToGuests(books: Books, party: string, reason: string, userId: string) {
  const { rounds, shares, rows } = await money(books.db, party), ended = await books.db.q.order.findMany({ where: { tableSessionId: party, status: 'CANCELLED' }, select: { items: { select: { id: true } } } })
  const over = overpaidBy([...rounds, ...ended.map((o): Round => ({ totalMinor: 0n, adjustedMinor: 0n, dishes: o.items.map(({ id }) => ({ id, lineTotalMinor: 0n, voided: true })) }))], shares)
  for (const s of rows) { const paid = s.payments.find((p) => isPaid(p.status)); if (paid) await books.askBack(paid.id, over.get(s.id) ?? 0n, reason, userId) }
}
/** The staff cancels an order. A round of a table has its money in the parts of the bill. Call it in a transaction. */
export async function cancelOrder(ending: Ending, id: string, who: (branchId: string) => Actor, reason: string) {
  const { books } = ending, { db } = books, tx = db.q, found = await tx.order.findUnique({ where: { id }, select: { tableSessionId: true, branchId: true, items: { select: { id: true } } } })
  if (!found) throw new DomainError('NOT_FOUND')
  const { tableSessionId: party, branchId } = found
  mustBeIn('orders.cancel', branchId)
  // The party first, like everywhere at a table.
  if (party) { mustBeOpen(await lockParty(tx, party)); await lockShares(tx, party); await freeShares(tx, await money(db, party), found.items, new Date()) }
  await endOrder(ending, id, 'CANCELLED', who(branchId), reason)
  if (party) { await backToGuests(books, party, reason, me().userId); await changed(db, party) }
}

export type Adjustment = { type: AdjustmentType; orderItemId?: string; amountMinor?: number; reason: string }
/** VOID: the dish is not made or was wrong. COMP: the guest keeps it and pays nothing for it. DISCOUNT: an amount by hand. Call it in a transaction. */
export async function adjustOrder(ending: Ending, id: string, { type, orderItemId, amountMinor }: Adjustment, reason: string, userId: string) {
  const { books } = ending, { db } = books, tx = db.q, now = new Date(), found = await tx.order.findUnique({ where: { id }, select: { tableSessionId: true, branchId: true } })
  if (!found) throw new DomainError('NOT_FOUND')
  const { tableSessionId: party, branchId } = found
  mustBeIn('orders.adjust', branchId)
  // The party first, like everywhere at a table.
  if (party) { mustBeOpen(await lockParty(tx, party)); await lockShares(tx, party) }
  const { facts } = await lockOrder(db, id), o = await tx.order.findUniqueOrThrow({ where: { id }, include: { items: true, adjustments: true, payments: true } })
  if (['REJECTED', 'CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'].includes(facts.status)) throw new DomainError('ORDER_STATE_INVALID', { from: facts.status })
  if (o.payments.some((p) => isOpen(p.status) && isWrong(p))) throw new DomainError('WRONG_AMOUNT')
  // The guest is paying the old amount on the phone at this moment.
  if (o.payments.some((p) => isOpen(p.status) && !isCash(p.method))) throw new DomainError('SHARE_LOCKED')
  const dish = o.items.find((i) => i.id === orderItemId), had = o.adjustments.filter((a) => a.orderItemId === orderItemId && a.type !== 'DISCOUNT')
  if (orderItemId && !dish) throw new DomainError('NOT_FOUND')

  let off: bigint
  if (type === 'DISCOUNT') {
    if (!amountMinor) throw wrong('amountMinor', 'required')
    off = BigInt(amountMinor)
    if (off > dueOf(o)) throw wrong('amountMinor', 'max')
  } else {
    if (!dish) throw wrong('orderItemId', 'required')
    // The server knows what a dish costs (BR-01).
    if (amountMinor !== undefined) throw wrong('amountMinor', 'calculated')
    if (had.some((a) => a.type === 'VOID' || type === 'COMP')) throw new DomainError('ORDER_STATE_INVALID', { from: had[0]?.type, to: type })
    off = worthOf({ totalMinor: o.totalMinor, terms: termsOf(o.priceTerms, o), dishes: o.items, adjustments: o.adjustments }, dish.id)
    if (off === 0n && type === 'COMP') throw wrong('orderItemId', 'free')
  }
  if (party) {
    const bills = await money(db, party), { shares, rows } = bills
    noWrongAmount(rows.filter((s) => s.items.some((x) => o.items.some((i) => i.id === x.orderItemId))))
    if (type !== 'DISCOUNT' && dish) {
      // Waiting helps while somebody pays, not after it.
      if (shares.some((s) => s.status === 'PAID' && s.items.some((x) => x.orderItemId === dish.id))) throw new DomainError('ALREADY_PAID')
      mayTakeOff(dish.id, shares, now)
    }
    await freeShares(tx, bills, o.items, now)
  }

  await tx.orderAdjustment.create({ data: { id: newId(), orderId: id, orderItemId: dish?.id ?? null, type, amountMinor: off, reason, createdByUserId: userId } })
  await record(db, { action: 'order.adjusted', entity: 'order', entityId: id, branchId, changes: { type, orderItemId: dish?.id ?? null, amountMinor: String(off), reason } })
  // What the kitchen has not started can be sold again.
  if (type === 'VOID' && dish?.kitchenStage === 'QUEUED') await putBack(db, branchId, [dish])
  const next = type === 'VOID' ? followDishes((await lockOrder(db, id)).facts) : []
  for (const to of next) await (to === 'CANCELLED' ? endOrder(ending, id, to, { type: 'SYSTEM' }, reason) : moveOrder(db, id, to, { type: 'SYSTEM' }))
  // Without a dish the order is over, and endOrder() has given everything back.
  if (!next.includes('CANCELLED')) {
    const due = dueOf(o) - off, waiting = o.payments.filter((p) => isOpen(p.status)).map((p) => p.id)
    if (waiting.length) await tx.payment.updateMany({ where: { id: { in: waiting } }, data: due > 0n ? { amountMinor: due } : { status: 'CANCELLED' } })
    if (party) await backToGuests(books, party, reason, userId)
    else for (const p of o.payments) if (isPaid(p.status)) await books.askBack(p.id, p.amountMinor - due, reason, userId)
  }
  if (!next.length) { await showStage(db, id); await tell(db, id) }
  if (party) await changed(db, party)
}
