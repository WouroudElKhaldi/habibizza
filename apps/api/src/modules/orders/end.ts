import { DomainError } from '../../errors.ts'
import type { Books } from '../payments/books.ts'
import type { Promotions } from '../promotions/promotions.ts'
import { lockOrder, moveOrder } from './move.ts'
import { RETRY_MINUTES, type Actor } from './orders.rules.ts'
import { returnStock } from './stock.ts'

/** When a trip is over, nobody needs to know any more where the rider was. */
export const nowhere = { lastLatitude: null, lastLongitude: null, locatedAt: null }
export type Ending = { books: Books; promotions: Promotions }
/** Cancelled or rejected: nothing waits for money any more, what was paid goes back by itself, a code may be used again, and what was not started goes back into stock. */
export async function endOrder({ books, promotions }: Ending, id: string, to: 'CANCELLED' | 'REJECTED', by: Actor, reason: string) {
  const { db } = books
  await moveOrder(db, id, to, by, { reason })
  // A link of Whish ends by itself. Until then the guest could still pay there, and that money is found and sent back.
  await db.q.payment.updateMany({ where: { orderId: id, method: { not: 'WHISH' }, status: { in: ['PENDING', 'REQUIRES_ACTION', 'AUTHORIZED'] } }, data: { status: 'CANCELLED', nextCheckAt: null } })
  await db.q.delivery.updateMany({ where: { orderId: id, status: { in: ['PICKED_UP', 'ARRIVED'] } }, data: { status: 'FAILED', failureReason: reason.slice(0, 200), ...nowhere } })
  await returnStock(db, id)
  await promotions.giveBack(id)
  await books.giveBackOrder(id, reason)
}

/** For the worker: nobody answered in time (BR-31), or nobody tried to pay again. The rules check every order once more, so two workers do no harm. */
export async function lateOrders(ending: Ending) {
  const { books } = ending
  const due = await books.db.apart.$queryRaw<{ id: string; status: string }[]>`
    SELECT o.id, o.status::text AS status FROM orders o JOIN branches b ON b.id = o.branch_id
    CROSS JOIN LATERAL (SELECT coalesce((SELECT max(h.created_at) FROM order_status_history h WHERE h.order_id = o.id), o.created_at) AS at) since
    CROSS JOIN LATERAL (SELECT max(p.captured_at) AS at FROM payments p WHERE p.order_id = o.id AND p.status = 'CAPTURED') paid
    WHERE o.status IN ('PENDING', 'PAYMENT_FAILED') AND ((o.status = 'PAYMENT_FAILED' AND since.at <= now() - make_interval(mins => ${RETRY_MINUTES}::int))
       OR (o.status = 'PENDING' AND greatest(since.at, paid.at) <= now() - make_interval(mins => b.accept_timeout_min::int)
           AND (o.payment_method IS NULL OR o.payment_method::text LIKE 'CASH%' OR paid.at IS NOT NULL)))
    ORDER BY o.created_at LIMIT 20`
  let done = 0
  for (const { id, status } of due) {
    try {
      await books.db.transaction(async () => {
        // Somebody may have accepted it, or tried to pay again, since it was found.
        if ((await lockOrder(books.db, id)).facts.status !== status) return
        await (status === 'PENDING' ? endOrder(ending, id, 'REJECTED', { type: 'SYSTEM' }, 'Nobody answered in time') : endOrder(ending, id, 'CANCELLED', { type: 'SYSTEM' }, 'Not paid in time'))
        done++
      })
    } catch (e) { if (!(e instanceof DomainError)) throw e }
  }
  return done > 0
}
