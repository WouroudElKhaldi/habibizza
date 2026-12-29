import { DomainError } from '../../errors.ts'
import type { BillShareStatus, SplitMode } from '../../generated/prisma/enums.ts'
import { allocate } from '../pricing/pricing.rules.ts'

// The bill of a table and who pays which part of it (BR-40 to BR-47). Tips are not in here: they belong to the share of who gives them.

/** One order of the party. Rejected and cancelled ones are left out. */
export type Round = {
  totalMinor: bigint
  /** Taken off since: dishes, gifts, discounts by hand. */
  adjustedMinor: bigint
  dishes: readonly { id: string; lineTotalMinor: bigint; voided: boolean }[]
}
export type Share = {
  id: string; guestId: string | null; mode: SplitMode; status: BillShareStatus
  /** Until then its dishes are kept for this guest. */
  lockedUntil: Date | null
  /** The payment company has not said yes or no. */
  paymentPending: boolean
  items: readonly { orderItemId: string; allocatedMinor: bigint }[]
}
export type BillDish = {
  id: string
  /** What this dish costs on the bill: its price with its part of tax, service and discount. */
  dueMinor: bigint
  /** Paid, or being paid by somebody now. */
  coveredMinor: bigint
  paidMinor: bigint
}
export type Bill = {
  dishes: BillDish[]
  dueMinor: bigint; paidMinor: bigint; reservedMinor: bigint
  /** Nobody pays for it yet. */
  openMinor: bigint
  /** Not paid: open and being paid. */
  remainingMinor: bigint
  /** Paid for something that was taken off later. Goes back as a refund, never to another guest's part. */
  overpaidMinor: bigint
}

const sum = (list: readonly bigint[]) => list.reduce((a, b) => a + b, 0n)
const most = (a: bigint, b: bigint) => (a > b ? a : b), least = (a: bigint, b: bigint) => (a < b ? a : b)

/** Keeps its dishes away from others. A share that nobody paid in time does not (BR-45). */
export const holds = (s: Share, now: Date) => s.status === 'PAID' || (s.status !== 'CANCELLED' && (s.paymentPending || (s.lockedUntil !== null && s.lockedUntil > now)))
const partOf = (s: Share, dish: string) => sum(s.items.filter((i) => i.orderItemId === dish).map((i) => i.allocatedMinor))

export function bill(rounds: readonly Round[], shares: readonly Share[], now: Date): Bill {
  const held = shares.filter((s) => holds(s, now))
  let overpaid = 0n
  const dishes = rounds.flatMap((r): BillDish[] => {
    const live = r.dishes.filter((d) => !d.voided), total = most(0n, r.totalMinor - r.adjustedMinor)
    const covered = live.map((d) => sum(held.map((s) => partOf(s, d.id)))), paid = live.map((d) => sum(held.filter((s) => s.status === 'PAID').map((s) => partOf(s, d.id))))
    overpaid += most(0n, sum(paid) - total)
    // After a correction the rest is divided again. What somebody took keeps its price, and the difference goes to dishes that are still open.
    const due = allocate(total, live.map((d) => d.lineTotalMinor)).map((d, i) => most(d, covered[i] ?? 0n))
    let over = sum(due) - total
    return live.map((d, i) => {
      const taken = covered[i] ?? 0n, cut = least(over, (due[i] ?? 0n) - taken)
      over -= cut
      return { id: d.id, dueMinor: (due[i] ?? 0n) - cut, coveredMinor: taken, paidMinor: paid[i] ?? 0n }
    })
  })
  const due = sum(dishes.map((d) => d.dueMinor)), covered = sum(dishes.map((d) => d.coveredMinor)), paid = sum(dishes.map((d) => d.paidMinor))
  return { dishes, dueMinor: due, paidMinor: paid, reservedMinor: covered - paid, openMinor: due - covered, remainingMinor: due - paid, overpaidMinor: overpaid }
}

export type Ask = { guestId: string | null; mode: SplitMode; /** BY_ITEM: `splitWith` people eat this dish together. */ orderItems?: readonly { orderItemId: string; splitWith?: number }[]; /** EQUAL */ people?: number; /** AMOUNT */ amountMinor?: bigint }
export type NewShare = {
  /** Shares that make room: the earlier one of the same guest, and those that nobody paid in time. */
  cancel: string[]
  items: { orderItemId: string; allocatedMinor: bigint }[]
  amountMinor: bigint
}
/** What this guest is going to pay. Everything is given out to the last cent: whoever comes last gets the rest. */
export function newShare(rounds: readonly Round[], shares: readonly Share[], ask: Ask, now: Date): NewShare {
  const unpaid = shares.filter((s) => s.status === 'DRAFT' || s.status === 'LOCKED'), mine = unpaid.filter((s) => s.guestId !== null && s.guestId === ask.guestId)
  if (mine.some((s) => s.paymentPending)) throw new DomainError('SHARE_LOCKED')
  const others = shares.filter((s) => holds(s, now) && !mine.includes(s)), b = bill(rounds, others, now)
  if (b.openMinor <= 0n) throw new DomainError('NOTHING_LEFT_TO_PAY')

  const open = b.dishes.map((d) => ({ orderItemId: d.id, left: d.dueMinor - d.coveredMinor }))
  const fill = (amount: bigint) => { let rest = amount; return open.map(({ orderItemId, left }) => { const allocatedMinor = least(rest, left); rest -= allocatedMinor; return { orderItemId, allocatedMinor } }) }
  /** Equal parts, the first takes the extra cent (BR-43). Nothing when `taken` others leave only the rest. */
  const equal = (total: bigint, people: number, taken: number) => (taken < people - 1 ? allocate(total, Array.from({ length: people }, () => 1n))[taken] : undefined)

  let items: NewShare['items']
  switch (ask.mode) {
    case 'FULL': items = fill(b.openMinor); break
    case 'AMOUNT':
      if (!ask.amountMinor || ask.amountMinor <= 0n) throw new DomainError('VALIDATION_FAILED', { field: 'amountMinor' })
      items = fill(least(b.openMinor, ask.amountMinor)); break
    case 'EQUAL':
      if (!ask.people || !Number.isInteger(ask.people) || ask.people < 2) throw new DomainError('VALIDATION_FAILED', { field: 'people' })
      items = fill(least(b.openMinor, equal(b.dueMinor, ask.people, others.filter((s) => s.mode === 'EQUAL').length) ?? b.openMinor)); break
    case 'BY_ITEM':
      items = [...new Map(ask.orderItems?.map((x) => [x.orderItemId, x])).values()].map(({ orderItemId, splitWith = 1 }) => {
        const dish = b.dishes.find((d) => d.id === orderItemId)
        if (!dish) throw new DomainError('NOT_FOUND', { orderItemId })
        if (!Number.isInteger(splitWith) || splitWith < 1) throw new DomainError('VALIDATION_FAILED', { field: 'splitWith' })
        const left = dish.dueMinor - dish.coveredMinor
        if (left <= 0n && dish.dueMinor > 0n) throw new DomainError('ITEM_ALREADY_CLAIMED', { orderItemId })
        return { orderItemId, allocatedMinor: least(left, equal(dish.dueMinor, splitWith, others.filter((s) => partOf(s, orderItemId) > 0n).length) ?? left) }
      })
  }
  items = items.filter((i) => i.allocatedMinor > 0n)
  if (!items.length) throw new DomainError('NOTHING_LEFT_TO_PAY')
  return { cancel: unpaid.filter((s) => !others.includes(s)).map((s) => s.id), items, amountMinor: sum(items.map((i) => i.allocatedMinor)) }
}

/** A dish that somebody pays or has paid stays on the bill; first that share is cancelled or refunded. */
export function mayTakeOff(dish: string, shares: readonly Share[], now: Date): void {
  if (shares.some((s) => holds(s, now) && partOf(s, dish) > 0n)) throw new DomainError('SHARE_LOCKED')
}
/** BR-46. `mayWriteOff`: has the permission orders.adjust. */
export function mayClose(b: Bill, mayWriteOff: boolean, reason?: string): void {
  if (b.remainingMinor > 0n && !(mayWriteOff && reason?.trim())) throw new DomainError('BILL_NOT_SETTLED', { leftMinor: b.remainingMinor.toString() })
}
