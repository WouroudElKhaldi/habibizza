import type { FulfilmentType } from '../../generated/prisma/enums.ts'
import type { Round, Share } from '../tables/tables.rules.ts'
import { allocate, correction, divide, quote, type Offer, type Terms } from '../pricing/pricing.rules.ts'

// What an order gets cheaper by after it was placed. Its own sums never change (BR-10); what was taken off stands beside them.

const least = (n: bigint) => (n > 0n ? n : 0n)
/** What is really owed. */
export const dueOf = (o: { totalMinor: bigint; adjustments: readonly { amountMinor: bigint }[] }) => least(o.adjustments.reduce((left, a) => left - a.amountMinor, o.totalMinor))
/** The tax inside what is owed now, for the receipt. The tip has none. */
export function taxInside(o: { totalMinor: bigint; tipMinor: bigint; taxIncludedMinor: bigint; adjustments: readonly { amountMinor: bigint }[] }) {
  const before = o.totalMinor - o.tipMinor
  return before > 0n && o.adjustments.length ? divide(o.taxIncludedMinor * least(dueOf(o) - o.tipMinor), before) : o.taxIncludedMinor
}

type Kept = Omit<Terms, 'fulfilment' | 'tipMinor'>
const offer = ({ id, type, value, maxDiscountMinor, minSubtotalMinor }: Offer) => ({ id, type, value: String(value), maxDiscountMinor: maxDiscountMinor === null ? null : String(maxDiscountMinor), minSubtotalMinor: String(minSubtotalMinor) })
/** Tax, service, delivery fee and offers of the moment the order was placed. */
export const termsToSave = (t: Kept) => ({ taxBps: t.taxBps, pricesIncludeTax: t.pricesIncludeTax, serviceChargeBps: t.serviceChargeBps, deliveryFeeMinor: String(t.deliveryFeeMinor), code: t.code ? offer(t.code) : null, automatic: t.automatic.map(offer) })
type Saved = ReturnType<typeof termsToSave>
const offerOf = (o: Saved['automatic'][number]): Offer => ({ ...o, value: BigInt(o.value), maxDiscountMinor: o.maxDiscountMinor === null ? null : BigInt(o.maxDiscountMinor), minSubtotalMinor: BigInt(o.minSubtotalMinor) })
export const termsOf = (saved: unknown, o: { fulfilment: FulfilmentType; tipMinor: bigint }): Terms | undefined => {
  if (!saved) return undefined
  // Only termsToSave() writes this column, and the database never lets it change.
  const s = saved as Saved
  return { ...s, fulfilment: o.fulfilment, tipMinor: o.tipMinor, deliveryFeeMinor: BigInt(s.deliveryFeeMinor), code: s.code ? offerOf(s.code) : undefined, automatic: s.automatic.map(offerOf) }
}

export type Priced = {
  totalMinor: bigint
  /** Empty for an order from before the terms were saved. */
  terms: Terms | undefined
  dishes: readonly { id: string; unitPriceMinor: bigint; quantity: number }[]
  adjustments: readonly { type: 'VOID' | 'COMP' | 'DISCOUNT'; orderItemId: string | null; amountMinor: bigint }[]
}
/** What the order gets cheaper by without this dish: the whole order again, with the dishes that are left (order-lifecycle.md). Discounts by hand stay. */
export function worthOf(o: Priced, dish: string): bigint {
  const gone = new Set(o.adjustments.flatMap((a) => (a.type !== 'DISCOUNT' && a.orderItemId ? [a.orderItemId] : [])))
  if (gone.has(dish)) return 0n
  const now = dueOf(o), paid = o.dishes.filter((d) => !gone.has(d.id))
  if (!o.terms) return allocate(now, paid.map((d) => d.unitPriceMinor * BigInt(d.quantity)))[paid.findIndex((d) => d.id === dish)] ?? 0n
  const byHand = o.adjustments.reduce((all, a) => all + (a.type === 'DISCOUNT' ? a.amountMinor : 0n), 0n)
  return correction(now, least(quote(paid.filter((d) => d.id !== dish), o.terms).totalMinor - byHand))
}

/** What each paid part of a bill holds too much, round by round. It belongs to who paid that round, never to another guest. */
export function overpaidBy(rounds: readonly Round[], shares: readonly Share[]): Map<string, bigint> {
  const paid = shares.filter((s) => s.status === 'PAID'), over = new Map<string, bigint>()
  for (const r of rounds) {
    const parts = paid.map((s) => s.items.reduce((all, i) => (r.dishes.some((d) => d.id === i.orderItemId) ? all + i.allocatedMinor : all), 0n)), much = parts.reduce((a, b) => a + b, 0n) - least(r.totalMinor - r.adjustedMinor)
    if (much > 0n) for (const [i, part] of allocate(much, parts).entries()) { const id = paid[i]?.id; if (id) over.set(id, (over.get(id) ?? 0n) + part) }
  }
  return over
}
