import { DomainError, type ErrorCode } from '../../errors.ts'
import type { FulfilmentType, KitchenStage, OrderStatus, PaymentMethod } from '../../generated/prisma/enums.ts'

// Who may change an order, when, and to what: docs/04-architecture/order-lifecycle.md. Nothing else decides a status.

const MINUTE = 60_000
/** One step back in the kitchen, and one more try to pay. */
export const UNDO_MINUTES = 5, RETRY_MINUTES = 15

export type Dish = { stage: KitchenStage; stageChangedAt: Date | null; /** Goes through the oven. */ baked: boolean; voided: boolean }
export type OrderFacts = {
  status: OrderStatus
  /** Since when it has this status. */
  statusSince: Date
  fulfilment: FulfilmentType
  /** Empty for a table: there the bill is paid at the end. */
  paymentMethod: PaymentMethod | null
  totalMinor: bigint
  capturedMinor: bigint
  refundedMinor: bigint
  /** False for a table whose party is approved, and for an order typed by staff (BR-41). */
  needsAnswer: boolean
  /** After this moment an order without an answer is rejected (BR-31). */
  answerBy: Date | null
  riderUserId: string | null
  dishes: readonly Dish[]
}
/** A guest with a tracking link or at a table counts as CUSTOMER. Whether the order is theirs is checked when it is read. */
export type Actor = { type: 'CUSTOMER' } | { type: 'STAFF'; userId: string; permissions: ReadonlySet<string> } | { type: 'SYSTEM' }
export type How = { reason?: string; /** The rider typed the code of the customer. */ codeOk?: boolean }

export const paths: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED', 'PAYMENT_FAILED'],
  PAYMENT_FAILED: ['PENDING', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'PREPARING', 'DELIVERED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  REJECTED: ['REFUNDED'], CANCELLED: ['REFUNDED'], DELIVERED: ['REFUNDED'], REFUNDED: [],
}

const stages: readonly KitchenStage[] = ['QUEUED', 'OVEN', 'SLICE', 'PACK', 'READY', 'SERVED']
const rank = (s: KitchenStage) => stages.indexOf(s)
const live = (o: Pick<OrderFacts, 'dishes'>) => o.dishes.filter((d) => !d.voided)
const reached = (o: OrderFacts, s: KitchenStage) => live(o).length > 0 && live(o).every((d) => rank(d.stage) >= rank(s))
const started = (o: OrderFacts) => live(o).some((d) => rank(d.stage) > 0)
/** The order shows its slowest dish (BR-52). Empty when every dish was taken off. */
export const slowestStage = (o: Pick<OrderFacts, 'dishes'>) => stages[Math.min(...live(o).map((d) => rank(d.stage)))]

const online: readonly (PaymentMethod | null)[] = ['WHISH', 'WHISH_QR', 'ONLINE_CARD']
const paid = (o: OrderFacts) => o.capturedMinor >= o.totalMinor
const later = (since: Date, minutes: number, now: Date) => now.getTime() - since.getTime() >= minutes * MINUTE

/** Refuses a change that is not allowed; says nothing when it is. */
export function transition(o: OrderFacts, to: OrderStatus, by: Actor, now: Date, how: How = {}): void {
  const no = paths[o.status].includes(to) ? refusal(o, to, by, now, how) : 'ORDER_STATE_INVALID'
  if (no) throw new DomainError(no, no === 'VALIDATION_FAILED' ? { field: 'reason' } : { from: o.status, to })
}

function refusal(o: OrderFacts, to: OrderStatus, by: Actor, now: Date, how: How): ErrorCode | undefined {
  const may = (permission: string) => by.type === 'STAFF' && by.permissions.has(permission)
  const rider = by.type === 'STAFF' && by.userId === o.riderUserId && may('deliveries.progress')
  /** The people who may do it, and what must be true before the system does it by itself. */
  const only = (person: boolean, itself: boolean): ErrorCode | undefined => (by.type === 'SYSTEM' ? (itself ? undefined : 'ORDER_STATE_INVALID') : person ? undefined : 'FORBIDDEN')

  switch (to) {
    case 'CONFIRMED': return only(may('orders.accept'), !o.needsAnswer) ?? (online.includes(o.paymentMethod) && !paid(o) ? 'ORDER_STATE_INVALID' : undefined)
    case 'REJECTED': return only(may('orders.accept'), o.answerBy !== null && now >= o.answerBy)
    case 'PAYMENT_FAILED': return only(false, true)
    case 'PENDING': return only(by.type === 'CUSTOMER', true)
    case 'CANCELLED': {
      // BR-32
      if (by.type === 'CUSTOMER') return o.status === 'PENDING' || (o.status === 'CONFIRMED' && !started(o)) ? undefined : 'ORDER_NOT_CANCELLABLE'
      // By itself: nobody paid in time, every dish was taken off, or the party left before a waiter approved the round.
      const itself = o.status === 'PAYMENT_FAILED' ? later(o.statusSince, RETRY_MINUTES, now) : live(o).length === 0 || (o.status === 'PENDING' && o.fulfilment === 'DINE_IN')
      return only(may('orders.cancel') || (rider && o.status === 'OUT_FOR_DELIVERY'), itself) ?? (how.reason?.trim() ? undefined : 'VALIDATION_FAILED')
    }
    // Back from READY only because a dish went back; moveDish() has checked the 5 minutes.
    case 'PREPARING': return o.status === 'READY' ? only(false, live(o).length > 0 && !reached(o, 'READY')) : only(may('orders.progress'), started(o))
    case 'READY': return only(may('orders.progress'), reached(o, 'READY'))
    case 'OUT_FOR_DELIVERY': return o.fulfilment === 'DELIVERY' ? only(rider || may('orders.progress'), false) : 'ORDER_STATE_INVALID'
    case 'DELIVERED':
      if (o.fulfilment === 'DELIVERY') return o.status !== 'OUT_FOR_DELIVERY' ? 'ORDER_STATE_INVALID' : may('orders.progress') ? undefined : rider && !how.codeOk ? 'HANDOVER_CODE_INVALID' : only(rider, false)
      if (o.fulfilment === 'DINE_IN') return only(may('tables.serve') || may('orders.progress'), reached(o, 'SERVED'))
      return only(may('orders.progress'), false) ?? (paid(o) ? undefined : 'BILL_NOT_SETTLED')
    case 'REFUNDED': return only(false, o.capturedMinor > 0n && o.refundedMinor === o.capturedMinor)
  }
}

/** Where a dish may go now: one step on, or one step back for 5 minutes. Without an oven it is ready at once; only a table is served dish by dish. */
export function dishSteps(o: Pick<OrderFacts, 'fulfilment'>, d: Dish, now: Date): { on?: KitchenStage; back?: KitchenStage } {
  const path = stages.filter((s) => (d.baked || s === 'QUEUED' || rank(s) >= rank('READY')) && (o.fulfilment === 'DINE_IN' || s !== 'SERVED'))
  const on = path.find((s) => rank(s) > rank(d.stage)), back = path.findLast((s) => rank(s) < rank(d.stage))
  return { ...(on && { on }), ...(back && d.stageChangedAt && !later(d.stageChangedAt, UNDO_MINUTES, now) && { back }) }
}
export function moveDish(o: Pick<OrderFacts, 'status' | 'fulfilment'>, d: Dish, to: KitchenStage, by: Actor, now: Date): void {
  if (by.type !== 'STAFF' || !(by.permissions.has('kitchen.progress') || (to === 'SERVED' && by.permissions.has('tables.serve')))) throw new DomainError('FORBIDDEN')
  const { on, back } = dishSteps(o, d, now)
  if (d.voided || !['CONFIRMED', 'PREPARING', 'READY'].includes(o.status) || (to !== on && to !== back)) throw new DomainError('ORDER_STATE_INVALID', { from: d.stage, to })
}

/** After a dish has moved or was taken off: the changes that the system makes to the order, one after the other. */
export function followDishes(o: OrderFacts): OrderStatus[] {
  if (live(o).length === 0) return paths[o.status].includes('CANCELLED') ? ['CANCELLED'] : []
  const out: OrderStatus[] = []
  let status = o.status
  const go = (to: OrderStatus) => { status = to; out.push(to) }
  if (status === 'CONFIRMED' && started(o)) go('PREPARING')
  if (status === 'PREPARING' && reached(o, 'READY')) go('READY')
  else if (status === 'READY' && !reached(o, 'READY')) go('PREPARING')
  if (status === 'READY' && o.fulfilment === 'DINE_IN' && reached(o, 'SERVED')) go('DELIVERED')
  return out
}
