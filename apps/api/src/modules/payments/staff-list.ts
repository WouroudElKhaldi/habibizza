import type { Database } from '../../database.ts'
import type { Input } from '../../http.ts'
import { wrong } from '../../text.ts'
import { branchFilter } from '../access/access.ts'
import { isWrong, refundable } from './payments.rules.ts'

/** Payments for the staff, newest first: what it was for, who took it, and what can still be given back. */
export async function paymentsForStaff(db: Database, { query }: Input) {
  const branches = branchFilter('payments.read', query['branchId'] as string | undefined), limit = Number(query['limit'] ?? 20), after = query['cursor'] as string | undefined
  if (after && !/^[0-9a-f-]{36}$/.test(after)) throw wrong('cursor', 'format')
  const rows = await db.q.payment.findMany({
    where: { ...(query['toSendBack'] ? { failureCode: 'AMOUNT_MISMATCH' } : {}), ...(after ? { id: { lt: after } } : {}), ...(branches ? { OR: [{ order: { branchId: { in: branches } } }, { billShare: { session: { table: { branchId: { in: branches } } } } }] } : {}) },
    include: { refunds: { select: { status: true, amountMinor: true } }, order: { select: { branchId: true, orderNumber: true, tipMinor: true } }, billShare: { select: { tipMinor: true, session: { select: { table: { select: { branchId: true, number: true } } } } } } },
    orderBy: { id: 'desc' }, take: limit + 1,
  })
  const page = rows.slice(0, limit), names = new Map((await db.q.user.findMany({ where: { id: { in: page.flatMap((p) => p.collectedByUserId ?? []) } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName ?? '']))
  return {
    items: page.map((p) => {
      const { order, billShare, collectedByUserId: by } = p, table = billShare?.session.table, tip = order?.tipMinor ?? billShare?.tipMinor ?? 0n
      return {
        id: p.id, status: p.status, method: p.method, amountMinor: Number(p.amountMinor), currency: p.currency, branchId: order?.branchId ?? table?.branchId ?? '', label: order ? `#${order.orderNumber}` : `Table ${table?.number ?? ''}`,
        createdAt: p.createdAt.toISOString(), capturedAt: p.capturedAt?.toISOString() ?? null, tipMinor: Number(tip < p.amountMinor ? tip : p.amountMinor), refundedMinor: Number(p.refundedMinor), refundableMinor: p.capturedAt ? Number(refundable(p.amountMinor, p.refunds)) : 0,
        toSendBack: isWrong(p) && p.receivedMinor !== null ? { amountMinor: Number(p.receivedMinor), currency: p.receivedCurrency ?? '' } : null,
        tendered: p.tendered, takenBy: by ? { id: by, fullName: names.get(by) ?? '' } : null,
      }
    }),
    nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
  }
}
