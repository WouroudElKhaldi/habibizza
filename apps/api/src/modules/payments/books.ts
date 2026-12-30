import { record } from '../../audit.ts'
import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Log } from '../../http.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import { handOut, toText } from '../cash/cash.rules.ts'
import { till } from '../cash/cash.ts'
import { dueOf } from '../orders/adjust.rules.ts'
import { lockOrder, moveOrder } from '../orders/move.ts'
import { isCash } from './ways.ts'
import { byHand, decide, isOpen, isPaid, isWrong, nextCheck, refundable, type Step } from './payments.rules.ts'
import type { Answer, RefundAnswer } from './provider.ts'

// Everything that writes payments and refunds. All of it runs inside a transaction, and nothing here talks to a provider.

const inSeconds = (s: number | undefined) => (s === undefined ? null : new Date(Date.now() + s * 1_000))
const targets = { order: { select: { id: true, status: true, branchId: true, orderNumber: true, userId: true } }, billShare: { select: { id: true, status: true, sessionId: true, session: { select: { table: { select: { branchId: true } } } } } } } as const

export class Books {
  readonly db: Database
  readonly log: Log
  constructor(db: Database, log: Log) { this.db = db; this.log = log }

  /** Order or part of a bill first, then the payment: always in this order, so that nobody waits for each other. */
  async lock(id: string) {
    const tx = this.db.q
    await tx.$queryRaw`SELECT o.id FROM orders o JOIN payments p ON p.order_id = o.id WHERE p.id = ${id}::uuid FOR UPDATE OF o`
    await tx.$queryRaw`SELECT b.id FROM bill_shares b JOIN payments p ON p.bill_share_id = b.id WHERE p.id = ${id}::uuid FOR UPDATE OF b`
    const found = await tx.$queryRaw<unknown[]>`SELECT id FROM payments WHERE id = ${id}::uuid FOR UPDATE`
    if (!found.length) throw new DomainError('NOT_FOUND')
    const p = await tx.payment.findUniqueOrThrow({ where: { id }, include: targets }), branchId = p.order?.branchId ?? p.billShare?.session.table.branchId ?? ''
    const others = await tx.payment.count({ where: { id: { not: id }, ...(p.orderId ? { orderId: p.orderId } : { billShareId: p.billShareId }), status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'] } } })
    const alive = p.order ? !['REJECTED', 'CANCELLED', 'REFUNDED'].includes(p.order.status) : p.billShare !== null && ['DRAFT', 'LOCKED'].includes(p.billShare.status)
    return { p, branchId, paidElsewhere: others > 0, wanted: alive && others === 0 }
  }
  private hears(l: Awaited<ReturnType<Books['lock']>>) { return [...(l.p.order ? [`order:${l.p.order.id}`] : []), ...(l.p.billShare ? [`table:${l.p.billShare.sessionId}`] : []), `branch:${l.branchId}`] }
  /** Somebody has to look at it. The event tells every screen of the branch that there is something, the list of changes says what. */
  async alarm(what: 'amount' | 'late' | 'unknown' | 'by-hand' | 'refund-failed', paymentId: string, branchId: string, changes: Prisma.InputJsonObject = {}) {
    await record(this.db, { action: `payment.alarm.${what}`, entity: 'payment', entityId: paymentId, branchId, by: 'SYSTEM', changes })
    await emit(this.db, { type: 'payment.alarm', about: paymentId, data: { what }, live: [`branch:${branchId}`] })
    this.log({ level: 'error', event: 'payment-alarm', error: `${what} ${paymentId}` })
  }

  /** What the provider said. Any number of these at once: the first one changes something, the others find it done. */
  settle(id: string, a: Answer): Promise<Step> {
    return this.db.transaction(async () => {
      const l = await this.lock(id), { p } = l, ageMinutes = (Date.now() - p.createdAt.getTime()) / 60_000
      const step = decide({ ...p, ageMinutes, wanted: l.wanted }, a)
      if (step === 'CAPTURE') await this.capture(l)
      else if (step === 'LATE') await this.late(l)
      else if (step === 'FAIL' || step === 'EXPIRE') await this.fail(l, step, ageMinutes)
      else if (step === 'MISMATCH' && a.status === 'CAPTURED') {
        await this.db.q.payment.update({ where: { id }, data: { failureCode: 'AMOUNT_MISMATCH', receivedMinor: a.amountMinor, receivedCurrency: a.currency.slice(0, 10), nextCheckAt: null } })
        await this.alarm('amount', id, l.branchId, { amountMinor: String(a.amountMinor), currency: a.currency })
      }
      else {
        const unknown = step === 'STILL_UNKNOWN'
        await this.db.q.payment.update({ where: { id }, data: { nextCheckAt: byHand(p) || p.capturedAt || (!p.providerReference && !isOpen(p.status)) ? null : inSeconds(nextCheck(p.status, ageMinutes)), ...(unknown ? { failureCode: 'UNKNOWN' } : {}) } })
        if (unknown) await this.alarm('unknown', id, l.branchId)
      }
      return step
    })
  }
  /** The money is there. `cash` is what went through the drawer. */
  async capture(l: Awaited<ReturnType<Books['lock']>>, more: object = {}) {
    const { p } = l
    await this.db.q.payment.update({ where: { id: p.id }, data: { status: 'CAPTURED', capturedAt: new Date(), failureCode: null, nextCheckAt: null, ...more } })
    await record(this.db, { action: 'payment.captured', entity: 'payment', entityId: p.id, branchId: l.branchId, ...(isCash(p.method) || p.method === 'WHISH_QR' ? {} : { by: 'PROVIDER' as const }), changes: { method: p.method, amountMinor: String(p.amountMinor), currency: p.currency } })
    await emit(this.db, { type: 'payment.captured', about: p.id, data: {}, live: this.hears(l) })
    if (p.billShare) await this.db.q.billShare.update({ where: { id: p.billShare.id }, data: { status: 'PAID', paidAt: new Date(), lockedUntil: null, requests: { updateMany: { where: { status: { not: 'DONE' } }, data: { status: 'DONE', handledAt: new Date() } } } } })
    if (!p.order) return
    // The order became cheaper after this payment was started.
    const o = await this.db.q.order.findUniqueOrThrow({ where: { id: p.order.id }, select: { totalMinor: true, adjustments: { select: { amountMinor: true } } } })
    await this.askBack(p.id, p.amountMinor - dueOf(o), 'Paid at the price before the correction', null)
    if (p.order.status === 'PAYMENT_FAILED') await moveOrder(this.db, p.order.id, 'PENDING', { type: 'SYSTEM' })
    // Typed by staff: nobody has to accept it, it only waited for the money.
    const { facts } = await lockOrder(this.db, p.order.id)
    if (facts.status === 'PENDING' && !facts.needsAnswer) await moveOrder(this.db, p.order.id, 'CONFIRMED', { type: 'SYSTEM' })
  }
  /** The order is over, or somebody has paid it already. The money goes back by itself. */
  private async late(l: Awaited<ReturnType<Books['lock']>>) {
    const { p } = l
    // Paid twice: one order has one payment in the books, so this one only keeps when the money came.
    await this.db.q.payment.update({ where: { id: p.id }, data: { ...(l.paidElsewhere ? { status: 'CANCELLED' as const } : { status: 'CAPTURED' as const }), capturedAt: new Date(), failureCode: 'LATE_MONEY', nextCheckAt: null } })
    await this.alarm('late', p.id, l.branchId)
    await this.giveBack(p.id, 'The money came too late')
  }
  private async fail(l: Awaited<ReturnType<Books['lock']>>, step: 'FAIL' | 'EXPIRE', ageMinutes: number) {
    const { p } = l, status = step === 'EXPIRE' ? 'CANCELLED' : 'FAILED'
    // A link that nobody ever opened cannot bring money any more.
    await this.db.q.payment.update({ where: { id: p.id }, data: { status, failureCode: step === 'EXPIRE' ? 'EXPIRED' : 'DECLINED', nextCheckAt: p.providerReference ? inSeconds(nextCheck(status, ageMinutes)) : null } })
    await emit(this.db, { type: 'payment.failed', about: p.id, data: {}, live: this.hears(l) })
    if (p.order?.status === 'PENDING') await moveOrder(this.db, p.order.id, 'PAYMENT_FAILED', { type: 'SYSTEM' })
  }
  /** The wrong sum has been sent back. From here it is a payment that did not work, and the order or the part of the bill can be paid again. */
  async wrongIsBack(l: Awaited<ReturnType<Books['lock']>>) {
    const { p } = l, open = isOpen(p.status)
    await this.db.q.payment.update({ where: { id: p.id }, data: { ...(open ? { status: 'FAILED' as const } : {}), failureCode: 'AMOUNT_RETURNED', nextCheckAt: null } })
    if (!open) return
    await emit(this.db, { type: 'payment.failed', about: p.id, data: {}, live: this.hears(l) })
    if (p.order?.status === 'PENDING') await moveOrder(this.db, p.order.id, 'PAYMENT_FAILED', { type: 'SYSTEM' })
  }

  /** A refund that waits for the yes of a second person. */
  async ask(paymentId: string, branchId: string, amountMinor: bigint, reason: string, userId: string | null) {
    const r = await this.db.q.refund.create({ data: { id: newId(), paymentId, amountMinor, reason, requestedByUserId: userId } })
    await record(this.db, { action: 'refund.requested', entity: 'refund', entityId: r.id, branchId, changes: { amountMinor: Number(amountMinor) } })
    await emit(this.db, { type: 'refund.requested', about: r.id, data: {}, live: [`branch:${branchId}`] })
    return r
  }
  /** `over` of this payment belongs to the guest. What went back already, for whatever reason, counts. */
  async askBack(paymentId: string, over: bigint, reason: string, userId: string | null) {
    const { p, branchId } = await this.lock(paymentId), left = refundable(p.amountMinor, await this.db.q.refund.findMany({ where: { paymentId } })), more = over - (p.amountMinor - left), part = more < left ? more : left
    if (part > 0n) await this.ask(paymentId, branchId, part, reason, userId)
  }
  /** Everything that is left of a payment, without a second person: late money, a cancelled or rejected order. */
  async giveBack(paymentId: string, reason: string) {
    const { p, branchId } = await this.lock(paymentId), from = p.cashShiftId ? { shiftId: p.cashShiftId } : {}
    if (!p.capturedAt) return
    // Nobody has to agree any more to what was asked before: all of it goes back.
    for (const { id } of await this.db.q.refund.findMany({ where: { paymentId, status: 'REQUESTED' }, orderBy: { id: 'asc' } })) {
      await this.db.q.refund.update({ where: { id }, data: { status: 'APPROVED' } })
      await record(this.db, { action: 'refund.approved', entity: 'refund', entityId: id, branchId, by: 'SYSTEM' })
      await this.start(id, from)
    }
    const left = refundable(p.amountMinor, await this.db.q.refund.findMany({ where: { paymentId } }))
    if (left <= 0n) return
    const r = await this.db.q.refund.create({ data: { id: newId(), paymentId, amountMinor: left, reason, status: 'APPROVED' } })
    await this.start(r.id, from)
  }
  /** For orders.ts: call it after an order was cancelled or rejected. */
  async giveBackOrder(orderId: string, reason: string) {
    for (const p of await this.db.q.payment.findMany({ where: { orderId, OR: [{ capturedAt: { not: null } }, { failureCode: 'AMOUNT_MISMATCH' }] }, select: { id: true, failureCode: true, order: { select: { branchId: true } } } })) {
      // Never by itself: it is not the sum in our books.
      if (isWrong(p)) await this.alarm('by-hand', p.id, p.order?.branchId ?? '')
      else await this.giveBack(p.id, reason)
    }
  }

  /**
   * An approved refund. Cash leaves an open drawer: the one that took it, or that of the people who asked and agreed.
   * Whish goes to the worker, because no provider is called inside a transaction. What nobody can do for us is done by hand.
   */
  async start(refundId: string, from: { shiftId?: string; people?: string[] }) {
    const tx = this.db.q, r = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } }), { p, branchId } = await this.lock(r.paymentId)
    if (isCash(p.method)) {
      const [drawer] = from.shiftId
        ? await tx.$queryRaw<{ id: string }[]>`SELECT id FROM cash_shifts WHERE id = ${from.shiftId}::uuid AND closed_at IS NULL FOR UPDATE`
        : await tx.$queryRaw<{ id: string }[]>`SELECT id FROM cash_shifts WHERE cashier_user_id = ANY(${from.people ?? []}::uuid[]) AND branch_id = ${branchId}::uuid AND closed_at IS NULL ORDER BY array_position(${from.people ?? []}::uuid[], cashier_user_id) LIMIT 1 FOR UPDATE`
      if (drawer) {
        const t = await till(this.db), { cash } = handOut(r.amountMinor, t)
        await tx.refund.update({ where: { id: r.id }, data: { cashShiftId: drawer.id, cashGiven: toText(cash), exchangeRate: t.rate ?? null } })
        return this.finish(r.id, 'SUCCEEDED')
      }
      if (from.people) throw new DomainError('NO_OPEN_SHIFT')
    }
    const byWorker = p.method === 'WHISH' && p.providerReference !== null
    await tx.refund.update({ where: { id: r.id }, data: { status: 'PROCESSING', nextCheckAt: byWorker ? new Date() : null } })
    if (!byWorker) await this.alarm('by-hand', p.id, branchId)
  }
  /** What became of a refund. A second answer changes nothing. */
  finish(refundId: string, a: RefundAnswer) {
    return this.db.transaction(async (tx) => {
      const { paymentId } = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, select: { paymentId: true } }), l = await this.lock(paymentId), r = await tx.refund.findUniqueOrThrow({ where: { id: refundId } }), { p } = l
      if (!['APPROVED', 'PROCESSING'].includes(r.status)) return
      if (a === 'PROCESSING') { await tx.refund.update({ where: { id: r.id }, data: { nextCheckAt: inSeconds(600) } }); return }
      if (a === 'NOT_SUPPORTED') { await tx.refund.update({ where: { id: r.id }, data: { nextCheckAt: null } }); return this.alarm('by-hand', p.id, l.branchId) }
      if (a === 'FAILED') { await tx.refund.update({ where: { id: r.id }, data: { status: 'FAILED', completedAt: new Date(), nextCheckAt: null } }); return this.alarm('refund-failed', p.id, l.branchId) }
      const back = p.refundedMinor + r.amountMinor, all = back === p.amountMinor
      await tx.refund.update({ where: { id: r.id }, data: { status: 'SUCCEEDED', completedAt: new Date(), nextCheckAt: null } })
      await tx.payment.update({ where: { id: p.id }, data: { refundedMinor: back, ...(isPaid(p.status) ? { status: all ? 'REFUNDED' as const : 'PARTIALLY_REFUNDED' as const } : {}) } })
      await record(this.db, { action: 'refund.done', entity: 'refund', entityId: r.id, branchId: l.branchId, changes: { amountMinor: String(r.amountMinor), method: p.method } })
      await emit(this.db, { type: 'refund.done', about: r.id, data: {}, live: this.hears(l) })
      if (all && isPaid(p.status) && p.order && ['REJECTED', 'CANCELLED', 'DELIVERED'].includes(p.order.status)) await moveOrder(this.db, p.order.id, 'REFUNDED', { type: 'SYSTEM' })
    })
  }
}
