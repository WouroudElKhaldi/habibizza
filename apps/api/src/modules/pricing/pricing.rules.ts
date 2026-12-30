import type { FulfilmentType, Intensity, Portion, PromotionType } from '../../generated/prisma/enums.ts'

// Every price of the restaurant (BR-01 to BR-11). Money is a whole number in the smallest unit; nothing here is ever a decimal number.

const sum = (list: readonly bigint[]) => list.reduce((a, b) => a + b, 0n)
const least = (a: bigint, b: bigint) => (a < b ? a : b)
/** a / b, rounded half up (BR-02). Neither is negative. */
export const divide = (a: bigint, b: bigint) => (2n * a + b) / (2n * b)
/** Basis points: 1100 = 11 %. */
const WHOLE = 10_000n
const percent = (of: bigint, bps: number) => divide(of * BigInt(bps), WHOLE)

export type Extra = { priceMinor: bigint; quantity: number; portion: Portion; intensity: Intensity }
/** One pizza as chosen. `sizes` holds the price of its size, for a half and half those of both pizzas: the dearer one counts, and what is added is paid once. */
export function unitPrice(sizes: readonly [bigint, bigint?], extras: readonly Extra[]): bigint {
  const [own, other = 0n] = sizes
  return (own > other ? own : other) + sum(extras.map((x) => {
    const full = x.priceMinor * (x.intensity === 'EXTRA' ? 2n : 1n)
    return (x.portion === 'WHOLE' ? full : (full + 1n) / 2n) * BigInt(x.quantity)
  }))
}

/** `value`: basis points for PERCENTAGE, minor units for FIXED_AMOUNT. Dates, limits and who may use it are checked before. */
export type Offer = { id: string; type: PromotionType; value: bigint; maxDiscountMinor: bigint | null; minSubtotalMinor: bigint }
export type Terms = {
  fulfilment: FulfilmentType
  /** Of the branch or its zone. Counts only for a delivery. */
  deliveryFeeMinor: bigint
  /** Counts only at a table. */
  serviceChargeBps: number
  taxBps: number
  pricesIncludeTax: boolean
  tipMinor: bigint
  /** The offer behind the code that was typed. */
  code?: Offer | undefined
  /** At most one of these is used: the best for the customer. */
  automatic: readonly Offer[]
}
export type Quote = {
  subtotalMinor: bigint; discountMinor: bigint; deliveryFeeMinor: bigint; serviceChargeMinor: bigint
  /** Added on top. */
  taxMinor: bigint
  /** Already inside the prices, for the receipt. */
  taxIncludedMinor: bigint
  tipMinor: bigint; totalMinor: bigint
  /** The offers that count, in the order they were used. */
  offers: string[]
}
export type PricedLine = { unitPriceMinor: bigint; quantity: number }
export const lineTotal = (l: PricedLine) => l.unitPriceMinor * BigInt(l.quantity)

/** The whole sum. When a dish is taken off: the same again with the dishes that are left and the offers of that order. */
export function quote(lines: readonly PricedLine[], t: Terms): Quote {
  const subtotal = sum(lines.map(lineTotal))
  const usable = (o: Offer) => subtotal > 0n && subtotal >= o.minSubtotalMinor
  // Codes are not for tables (BR-47).
  const code = t.code && t.fulfilment !== 'DINE_IN' && usable(t.code) ? [t.code] : []
  // BR-07: one code and one automatic offer. A percentage counts on what is left after the first, so both orders are tried.
  const ways = [code, ...t.automatic.filter((a) => usable(a) && a.id !== code[0]?.id).toSorted((a, b) => (a.id < b.id ? -1 : 1)).flatMap((a) => (code.length ? [[...code, a], [a, ...code]] : [[a]]))]
  return ways.map((offers) => withOffers(subtotal, offers, t)).reduce((best, q) => (q.totalMinor < best.totalMinor ? q : best))
}

function withOffers(subtotal: bigint, offers: readonly Offer[], t: Terms): Quote {
  let left = subtotal
  for (const o of offers) if (o.type !== 'FREE_DELIVERY') {
    const off = o.type === 'PERCENTAGE' ? percent(left, Number(o.value)) : o.value
    // Only the dishes get cheaper, down to nothing (BR-06).
    left -= least(left, o.maxDiscountMinor === null ? off : least(off, o.maxDiscountMinor))
  }
  const delivery = t.fulfilment === 'DELIVERY' && subtotal > 0n && !offers.some((o) => o.type === 'FREE_DELIVERY') ? t.deliveryFeeMinor : 0n
  const service = t.fulfilment === 'DINE_IN' ? percent(left, t.serviceChargeBps) : 0n
  const base = left + delivery + service
  const tax = t.pricesIncludeTax ? 0n : percent(base, t.taxBps)
  return {
    subtotalMinor: subtotal, discountMinor: subtotal - left, deliveryFeeMinor: delivery, serviceChargeMinor: service, taxMinor: tax,
    taxIncludedMinor: t.pricesIncludeTax ? divide(base * BigInt(t.taxBps), WHOLE + BigInt(t.taxBps)) : 0n,
    tipMinor: t.tipMinor, totalMinor: base + tax + t.tipMinor, offers: offers.map((o) => o.id),
  }
}

/** What an order gets cheaper by when a dish is taken off. Losing an offer must not make the rest dearer than the whole was. */
export const correction = (before: bigint, after: bigint) => (after < before ? before - after : 0n)

/** Splits an amount by weight, and the parts always add up: the largest remainder gets the extra cent, then who comes first (BR-44). */
export function allocate(total: bigint, weights: readonly bigint[]): bigint[] {
  const all = sum(weights)
  if (all === 0n) return weights.map((_, i) => (i === 0 ? total : 0n))
  const parts = weights.map((w, i) => ({ i, part: (total * w) / all, rest: (total * w) % all }))
  const extra = new Set(parts.toSorted((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1)).slice(0, Number(total - sum(parts.map((p) => p.part)))).map((p) => p.i))
  return parts.map((p) => p.part + (extra.has(p.i) ? 1n : 0n))
}

/** `rateMicros`: units of the second currency for one of ours, times a million, as saved with the payment (BR-11). `step`: its smallest note, 1,000 for LBP. */
export type Rate = { rateMicros: bigint; currencyExponent: number; step: bigint }
const scale = (r: Rate) => 10n ** BigInt(r.currencyExponent) * 1_000_000n
/** What to pay in the second currency, rounded to the nearest note. */
export const toSecondCurrency = (minor: bigint, r: Rate) => divide(minor * r.rateMicros, scale(r) * r.step) * r.step
/** What notes of the second currency are worth. A part of a cent is not counted. */
export const fromSecondCurrency = (amount: bigint, r: Rate) => (amount * scale(r)) / r.rateMicros
