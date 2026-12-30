import { record } from '../../audit.ts'
import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import type { KitchenStage, OrderStatus } from '../../generated/prisma/enums.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import { isPaid } from '../payments/payments.rules.ts'
import { dueOf } from './adjust.rules.ts'
import { slowestStage, transition, type Actor, type How, type OrderFacts } from './orders.rules.ts'

/** Newest first. */
export const newest = [{ createdAt: 'desc' }, { id: 'desc' }] satisfies Prisma.OrderStatusHistoryOrderByWithRelationInput[]
const factParts = {
  branch: { select: { acceptTimeoutMin: true, approveFirstRound: true } }, tableSession: { select: { approvedAt: true } }, delivery: { select: { riderUserId: true } },
  items: { select: { id: true, kitchenStage: true, stageChangedAt: true } }, adjustments: { select: { type: true, orderItemId: true, amountMinor: true } },
  payments: { select: { status: true, amountMinor: true, refundedMinor: true, capturedAt: true } }, history: { orderBy: newest, take: 1, select: { createdAt: true } },
} satisfies Prisma.OrderInclude

/** Only here a stage of the kitchen says something. */
export const inKitchen: readonly OrderStatus[] = ['CONFIRMED', 'PREPARING', 'READY'], noStage = { kitchenStage: null, stageStartedAt: null, stageExpectedSec: null }
const online: readonly (string | null)[] = ['WHISH', 'WHISH_QR', 'ONLINE_CARD']
const sum = (n: bigint[]) => n.reduce((a, b) => a + b, 0n)
/** A saved order as the rules see it. `history` starts with the newest line. */
export function factsOf(o: Prisma.OrderGetPayload<{ include: typeof factParts }>): OrderFacts {
  const paid = o.payments.filter((p) => isPaid(p.status)), statusSince = o.history[0]?.createdAt ?? o.createdAt, capturedMinor = sum(paid.map((p) => p.amountMinor)), dueMinor = dueOf(o)
  // Nobody can accept an order that still waits for its money, so the time for an answer starts when the money is there.
  const since = Math.max(statusSince.getTime(), ...paid.map((p) => p.capturedAt?.getTime() ?? 0)), waitsForMoney = online.includes(o.paymentMethod) && capturedMinor < dueMinor
  return {
    status: o.status, statusSince, fulfilment: o.fulfilment, paymentMethod: o.paymentMethod, totalMinor: dueMinor, capturedMinor, refundedMinor: sum(paid.map((p) => p.refundedMinor)),
    needsAnswer: o.takenByUserId === null && !(o.tableSessionId && (o.tableSession?.approvedAt || !o.branch.approveFirstRound)),
    answerBy: waitsForMoney ? null : new Date(since + o.branch.acceptTimeoutMin * 60_000), riderUserId: o.delivery?.riderUserId ?? null,
    // Whether a dish is baked only matters for its next step, not for the order.
    dishes: o.items.map((i) => ({ stage: i.kitchenStage, stageChangedAt: i.stageChangedAt, baked: true, voided: o.adjustments.some((a) => a.type === 'VOID' && a.orderItemId === i.id) })),
  }
}
/** The order as the rules see it, held until the transaction ends: two people never change one order at the same time. */
export async function lockOrder(db: Database, id: string) {
  if (!db.inTransaction) throw new Error('An order is only locked inside a transaction')
  const found = await db.q.$queryRaw<unknown[]>`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`
  if (!found.length) throw new DomainError('NOT_FOUND')
  const o = await db.q.order.findUniqueOrThrow({ where: { id }, include: factParts })
  return { id, branchId: o.branchId, version: o.version, facts: factsOf(o), live: [`order:${id}`, `branch:${o.branchId}`, ...(o.tableSessionId ? [`table:${o.tableSessionId}`] : []), ...(o.delivery?.riderUserId ? [`staff:${o.delivery.riderUserId}`] : [])] }
}
/** The only place that writes the status of an order. Status, history, event and audit are saved together. */
export async function moveOrder(db: Database, id: string, to: OrderStatus, by: Actor, how: How = {}) {
  const o = await lockOrder(db, id), now = new Date()
  transition(o.facts, to, by, now, how)
  const { count } = await db.q.order.updateMany({ where: { id, version: o.version }, data: { status: to, version: { increment: 1 }, ...(to === 'DELIVERED' ? { completedAt: now } : {}), ...(inKitchen.includes(to) ? {} : noStage) } })
  if (!count) throw new DomainError('VERSION_CONFLICT')
  await db.q.orderStatusHistory.create({ data: { id: newId(), orderId: id, fromStatus: o.facts.status, toStatus: to, actorType: by.type, actorUserId: by.type === 'STAFF' ? by.userId : null, reason: how.reason ?? null } })
  await record(db, { action: 'order.status', entity: 'order', entityId: id, branchId: o.branchId, by: by.type, changes: { from: o.facts.status, to } })
  await showStage(db, id)
  await tell(db, id)
}
/** Says that something about an order changed, never what: whoever hears it loads the order, and only gets what they may see. */
export async function tell(db: Database, id: string) {
  const { facts, version, live } = await lockOrder(db, id)
  await emit(db, { type: 'order.updated', about: id, data: { orderId: id, status: facts.status, version }, live })
}

/** What part of the preparation time a stage usually takes. Only for the moving picture on the phone; the promised time is a field of its own. */
const share: Record<KitchenStage, number> = { QUEUED: 0.4, OVEN: 0.4, SLICE: 0.1, PACK: 0.1, READY: 0.3, SERVED: 0 }
/** The order shows its slowest dish (BR-52), since when, and how long that usually takes. Call it after a dish has moved. */
export async function showStage(db: Database, id: string) {
  const { facts } = await lockOrder(db, id), o = await db.q.order.findUniqueOrThrow({ where: { id }, select: { kitchenStage: true, branch: { select: { prepMinutes: true } } } })
  const stage = inKitchen.includes(facts.status) ? slowestStage(facts) ?? null : null
  if (stage !== o.kitchenStage) await db.q.order.update({ where: { id }, data: stage ? { kitchenStage: stage, stageStartedAt: new Date(), stageExpectedSec: Math.round(share[stage] * o.branch.prepMinutes * 60) } : noStage })
}
