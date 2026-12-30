import { describe, expect, it } from 'vitest'
import { dueOf, taxInside, termsOf, termsToSave, worthOf, type Priced } from '../../src/modules/orders/adjust.rules.ts'
import { quote, type Offer } from '../../src/modules/pricing/pricing.rules.ts'

const offer: Offer = { id: 'ten', type: 'PERCENTAGE', value: 1_000n, maxDiscountMinor: 500n, minSubtotalMinor: 2_000n }
const kept = { taxBps: 1_100, pricesIncludeTax: false, serviceChargeBps: 0, deliveryFeeMinor: 300n, code: offer, automatic: [] }
const dishes = [{ id: 'a', unitPriceMinor: 1_000n, quantity: 1 }, { id: 'b', unitPriceMinor: 1_500n, quantity: 1 }, { id: 'c', unitPriceMinor: 333n, quantity: 3 }]
const about = { fulfilment: 'DELIVERY', tipMinor: 100n } as const
/** Like the database: written as JSON and read again. */
const terms = termsOf(JSON.parse(JSON.stringify(termsToSave(kept))), about)
const order = (more: Partial<Priced> = {}): Priced => ({ totalMinor: quote(dishes, { ...kept, ...about }).totalMinor, terms, dishes, adjustments: [], ...more })

describe('what an order gets cheaper by', () => {
  it('the saved terms are the terms of the order', () => expect(terms).toEqual({ ...kept, ...about }))
  it('one dish after the other: always what the rest costs alone, in every order', () => {
    for (const way of [['a', 'b', 'c'], ['c', 'a', 'b'], ['b', 'c', 'a']]) {
      let o = order()
      for (const [i, id] of way.slice(0, 2).entries()) {
        o = { ...o, adjustments: [...o.adjustments, { type: i ? 'COMP' : 'VOID', orderItemId: id, amountMinor: worthOf(o, id) }] }
        const rest = quote(dishes.filter((d) => !way.slice(0, i + 1).includes(d.id)), { ...kept, ...about }).totalMinor
        expect(dueOf(o)).toBeLessThanOrEqual(rest)
        // Never dearer than before, also when the rest is too small for the offer.
        if (rest <= o.totalMinor) expect(dueOf(o)).toBe(rest)
      }
    }
  })
  it('the receipt names only the tax that is inside what is owed now', () => {
    const o = { totalMinor: 3_500n, tipMinor: 100n, taxIncludedMinor: 337n }, off = (amountMinor: bigint) => taxInside({ ...o, adjustments: [{ amountMinor }] })
    // 11 % inside 34.00 is 3.37, inside 4.00 it is 0.40.
    expect([taxInside({ ...o, adjustments: [] }), off(3_000n), off(3_400n), off(3_500n)]).toEqual([337n, 40n, 0n, 0n])
    expect(taxInside({ totalMinor: 0n, tipMinor: 0n, taxIncludedMinor: 0n, adjustments: [{ amountMinor: 1n }] })).toBe(0n)
  })
  it('a dish that costs nothing already is worth nothing', () => expect(worthOf(order({ adjustments: [{ type: 'COMP', orderItemId: 'a', amountMinor: 900n }] }), 'a')).toBe(0n))
  it('an order from before: its part of what is owed, and nothing is left at the end', () => {
    let o = order({ terms: undefined })
    for (const { id } of dishes) o = { ...o, adjustments: [...o.adjustments, { type: 'VOID', orderItemId: id, amountMinor: worthOf(o, id) }] }
    expect([dueOf(o), o.adjustments.every((a) => a.amountMinor > 0n)]).toEqual([0n, true])
  })
})
