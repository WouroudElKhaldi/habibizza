import { record } from '../../audit.ts'
import { DomainError } from '../../errors.ts'
import type { AdjustmentType } from '../../generated/prisma/enums.ts'
import { newId } from '../../ids.ts'
import { wrong } from '../../text.ts'
import { mustBeIn } from '../access/access.ts'
import { isOpen, isPaid } from '../payments/payments.rules.ts'
import { isCash } from '../payments/ways.ts'
import { changed, dropShares, lockParty, lockShares, money, mustBeOpen } from '../tables/party.ts'
import { holds, mayTakeOff } from '../tables/tables.rules.ts'
import { dueOf, overpaidBy, termsOf, worthOf } from './adjust.rules.ts'
import { endOrder, type Ending } from './end.ts'
import { lockOrder, moveOrder, showStage, tell } from './move.ts'
import { followDishes } from './orders.rules.ts'
import { putBack } from './stock.ts'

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
    const { shares } = await money(db, party), unpaid = shares.filter((s) => s.status !== 'PAID' && s.items.some((x) => o.items.some((i) => i.id === x.orderItemId)))
    if (type !== 'DISCOUNT' && dish) {
      // Waiting helps while somebody pays, not after it.
      if (shares.some((s) => s.status === 'PAID' && s.items.some((x) => x.orderItemId === dish.id))) throw new DomainError('ALREADY_PAID')
      mayTakeOff(dish.id, shares, now)
    }
    // Somebody is about to pay the price of before.
    if (unpaid.some((s) => holds(s, now))) throw new DomainError('SHARE_LOCKED')
    // Their time is over. Nobody may pay them at the old price, and money that still comes for them goes back.
    await dropShares(tx, unpaid.map((s) => s.id))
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
    if (party) {
      const { rounds, shares, rows } = await money(db, party), over = overpaidBy(rounds, shares)
      for (const s of rows) { const paid = s.payments.find((p) => isPaid(p.status)); if (paid) await books.askBack(paid.id, over.get(s.id) ?? 0n, reason, userId) }
    } else for (const p of o.payments) if (isPaid(p.status)) await books.askBack(p.id, p.amountMinor - due, reason, userId)
  }
  if (!next.length) { await showStage(db, id); await tell(db, id) }
  if (party) await changed(db, party)
}
