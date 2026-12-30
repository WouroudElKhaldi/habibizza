import { record } from '../../audit.ts'
import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { OrderStatus } from '../../generated/prisma/enums.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import { isPaid } from '../payments/payments.rules.ts'
import { transition, type Actor, type How, type OrderFacts } from './orders.rules.ts'

/** The order as the rules see it, held until the transaction ends: two people never change one order at the same time. */
export async function lockOrder(db: Database, id: string) {
  if (!db.inTransaction) throw new Error('An order is only locked inside a transaction')
  const found = await db.q.$queryRaw<unknown[]>`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`
  if (!found.length) throw new DomainError('NOT_FOUND')
  const o = await db.q.order.findUniqueOrThrow({ where: { id }, include: { branch: { select: { acceptTimeoutMin: true, approveFirstRound: true } }, tableSession: { select: { approvedAt: true } }, delivery: { select: { riderUserId: true } }, items: { select: { id: true, kitchenStage: true, stageChangedAt: true } }, adjustments: { where: { type: 'VOID' }, select: { orderItemId: true } }, payments: { select: { status: true, amountMinor: true, refundedMinor: true } }, history: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } } } })
  const paid = o.payments.filter((p) => isPaid(p.status)), total = (n: bigint[]) => n.reduce((a, b) => a + b, 0n), statusSince = o.history[0]?.createdAt ?? o.createdAt
  const facts: OrderFacts = {
    status: o.status, statusSince, fulfilment: o.fulfilment, paymentMethod: o.paymentMethod, totalMinor: o.totalMinor, capturedMinor: total(paid.map((p) => p.amountMinor)), refundedMinor: total(paid.map((p) => p.refundedMinor)),
    needsAnswer: o.takenByUserId === null && !(o.tableSessionId && (o.tableSession?.approvedAt || !o.branch.approveFirstRound)),
    answerBy: new Date(statusSince.getTime() + o.branch.acceptTimeoutMin * 60_000), riderUserId: o.delivery?.riderUserId ?? null,
    // Whether a dish is baked only matters for its next step, not for the order.
    dishes: o.items.map((i) => ({ stage: i.kitchenStage, stageChangedAt: i.stageChangedAt, baked: true, voided: o.adjustments.some((a) => a.orderItemId === i.id) })),
  }
  return { id, branchId: o.branchId, version: o.version, facts }
}
/** The only place that writes the status of an order. Status, history, event and audit are saved together. */
export async function moveOrder(db: Database, id: string, to: OrderStatus, by: Actor, how: How = {}) {
  const o = await lockOrder(db, id), now = new Date()
  transition(o.facts, to, by, now, how)
  const { count } = await db.q.order.updateMany({ where: { id, version: o.version }, data: { status: to, version: { increment: 1 }, ...(to === 'DELIVERED' ? { completedAt: now } : {}) } })
  if (!count) throw new DomainError('VERSION_CONFLICT')
  await db.q.orderStatusHistory.create({ data: { id: newId(), orderId: id, fromStatus: o.facts.status, toStatus: to, actorType: by.type, actorUserId: by.type === 'STAFF' ? by.userId : null, reason: how.reason ?? null } })
  await record(db, { action: 'order.status', entity: 'order', entityId: id, branchId: o.branchId, by: by.type, changes: { from: o.facts.status, to } })
  await emit(db, { type: 'order.status', about: id, data: { status: to }, live: [`order:${id}`, `branch:${o.branchId}`] })
}
