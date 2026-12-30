import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { DomainError } from '../../errors.ts'
import type { RefundStatus } from '../../generated/prisma/enums.ts'
import { route, type Input } from '../../http.ts'
import { clean, wrong } from '../../text.ts'
import { branchFilter, me, mustBeIn } from '../access/access.ts'
import { Books } from './books.ts'
import { isWrong, refundable } from './payments.rules.ts'
import { shown as shownPayment, withTip } from './payments.ts'
import { isCash } from './ways.ts'

const shown = (r: { id: string; amountMinor: bigint; status: string; reason: string }) => ({ id: r.id, amountMinor: Number(r.amountMinor), status: r.status, reason: r.reason })
/** The worker has nobody to ask any more. */
const waitsForHand = (r: { status: string; nextCheckAt: Date | null }) => r.status === 'PROCESSING' && r.nextCheckAt === null

/** Money goes back only when two different people agree (UC-10). */
export class Refunds {
  private readonly books: Books
  constructor(books: Books) { this.books = books }
  private get db() { return this.books.db }

  /** Newest first. `byHand`: nobody but a person can bring this money back. */
  async list({ query }: Input) {
    const branches = branchFilter('refunds.request', query['branchId'] as string | undefined), limit = Number(query['limit'] ?? 20), after = query['cursor'] as string | undefined
    if (after && !/^[0-9a-f-]{36}$/.test(after)) throw wrong('cursor', 'format')
    const rows = await this.db.q.refund.findMany({
      where: { ...(after ? { id: { lt: after } } : {}), ...(query['status'] ? { status: query['status'] as RefundStatus } : {}), ...(branches ? { payment: { OR: [{ order: { branchId: { in: branches } } }, { billShare: { session: { table: { branchId: { in: branches } } } } }] } } : {}) },
      include: { payment: { select: { method: true, currency: true, order: { select: { branchId: true, orderNumber: true } }, billShare: { select: { session: { select: { table: { select: { branchId: true, number: true } } } } } } } } }, orderBy: { id: 'desc' }, take: limit + 1 })
    const page = rows.slice(0, limit), ids = page.flatMap((x) => [x.requestedByUserId, x.approvedByUserId]).filter((x) => x !== null), names = new Map((await this.db.q.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName ?? '']))
    const person = (id: string | null) => id === null ? null : { id, fullName: names.get(id) ?? '' }
    return {
      items: page.map((x) => {
        const { order, billShare, method, currency } = x.payment, table = billShare?.session.table
        return { ...shown(x), paymentId: x.paymentId, branchId: order?.branchId ?? table?.branchId ?? '', method, currency, label: order ? `#${order.orderNumber}` : `Table ${table?.number ?? ''}`, createdAt: x.createdAt.toISOString(), completedAt: x.completedAt?.toISOString() ?? null, requestedBy: person(x.requestedByUserId), decidedBy: person(x.approvedByUserId), reference: x.providerReference, byHand: waitsForHand(x) }
      }),
      nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
    }
  }

  request({ params, body }: Input<{ amountMinor: number; reason: string }>) {
    return this.db.transaction(async (tx) => {
      const { p, branchId } = await this.books.lock(params['id'] ?? ''), amountMinor = BigInt(body.amountMinor)
      mustBeIn('refunds.request', branchId)
      if (!p.capturedAt) throw new DomainError('ORDER_STATE_INVALID')
      const left = refundable(p.amountMinor, await tx.refund.findMany({ where: { paymentId: p.id } }))
      if (amountMinor > left) throw new DomainError('REFUND_TOO_LARGE', { leftMinor: Number(left) })
      return shown(await this.books.ask(p.id, branchId, amountMinor, clean(body.reason, 'reason'), me().userId))
    })
  }
  private async decide(id: string, work: (r: { id: string; paymentId: string; requestedByUserId: string | null }, branchId: string) => Promise<void>, byHand = false) {
    return this.db.transaction(async (tx) => {
      const found = await tx.refund.findUnique({ where: { id }, select: { paymentId: true } })
      if (!found) throw new DomainError('NOT_FOUND')
      const { branchId } = await this.books.lock(found.paymentId), r = await tx.refund.findUniqueOrThrow({ where: { id } })
      mustBeIn('refunds.approve', branchId)
      if (byHand ? !waitsForHand(r) : r.status !== 'REQUESTED') throw new DomainError('ORDER_STATE_INVALID')
      await work(r, branchId)
      return shown(await tx.refund.findUniqueOrThrow({ where: { id } }))
    })
  }
  approve({ params }: Input) {
    const { userId } = me()
    return this.decide(params['id'] ?? '', async (r, branchId) => {
      if (r.requestedByUserId === userId) throw new DomainError('SAME_PERSON')
      await this.db.q.refund.update({ where: { id: r.id }, data: { status: 'APPROVED', approvedByUserId: userId } })
      await record(this.db, { action: 'refund.approved', entity: 'refund', entityId: r.id, branchId })
      // Who asked stands in front of the guest. Without an open drawer there, the money comes from who says yes.
      await this.books.start(r.id, { people: [r.requestedByUserId ?? '', userId].filter(Boolean) })
    })
  }
  deny({ params, body }: Input<{ reason: string }>) {
    return this.decide(params['id'] ?? '', async (r, branchId) => {
      await this.db.q.refund.update({ where: { id: r.id }, data: { status: 'DENIED', completedAt: new Date(), ...(r.requestedByUserId === me().userId ? {} : { approvedByUserId: me().userId }) } })
      await record(this.db, { action: 'refund.denied', entity: 'refund', entityId: r.id, branchId, changes: { reason: clean(body.reason, 'reason') } })
    })
  }
  /** Somebody sent the money back outside of this system, and says with which transfer. */
  done({ params, body }: Input<{ reference: string }>) {
    const reference = clean(body.reference, 'reference')
    if (!reference) throw wrong('reference', 'required')
    return this.decide(params['id'] ?? '', async (r, branchId) => {
      const { method } = await this.db.q.payment.findUniqueOrThrow({ where: { id: r.paymentId }, select: { method: true } })
      // One transfer gives back one refund. Notes have no number, so there the words only stand in the list of changes.
      if (!isCash(method)) {
        // Two people who write the same one down come one after the other.
        await this.db.q.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`refund ${reference}`}, 0))`
        if (await this.db.q.refund.findUnique({ where: { providerReference: reference } })) throw wrong('reference', 'used')
        await this.db.q.refund.update({ where: { id: r.id }, data: { providerReference: reference } })
      }
      await record(this.db, { action: 'refund.by-hand', entity: 'refund', entityId: r.id, branchId, changes: { reference } })
      await this.books.finish(r.id, 'SUCCEEDED')
    }, true)
  }
  /** Another sum than ours arrived, and somebody has sent it back outside of this system. A refund cannot say this: the sum was never in our books. */
  sentBack({ params, body }: Input<{ amountMinor: number; currency: string; reason: string }>) {
    const reason = clean(body.reason, 'reason')
    if (!reason) throw wrong('reason', 'required')
    return this.db.transaction(async (tx) => {
      const l = await this.books.lock(params['id'] ?? ''), { p } = l
      mustBeIn('refunds.approve', l.branchId)
      if (!isWrong(p)) throw new DomainError('ORDER_STATE_INVALID')
      if (p.receivedMinor !== BigInt(body.amountMinor) || p.receivedCurrency !== body.currency) throw wrong('amountMinor', 'received')
      await this.books.wrongIsBack(l)
      await record(this.db, { action: 'payment.sent-back', entity: 'payment', entityId: p.id, branchId: l.branchId, changes: { amountMinor: body.amountMinor, currency: body.currency, reason } })
      return shownPayment(await tx.payment.findUniqueOrThrow({ where: { id: p.id }, include: withTip }))
    })
  }
}
Inject(Books)(Refunds, undefined, 0)
Controller()(Refunds)
route(Refunds, 'list', 'GET /staff/refunds')
route(Refunds, 'request', 'POST /staff/payments/{id}/refunds')
route(Refunds, 'approve', 'POST /staff/refunds/{id}/approve')
route(Refunds, 'deny', 'POST /staff/refunds/{id}/deny')
route(Refunds, 'done', 'POST /staff/refunds/{id}/done')
route(Refunds, 'sentBack', 'POST /staff/payments/{id}/sent-back')
