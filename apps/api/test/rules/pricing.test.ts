import { describe, expect, it } from 'vitest'
import { allocate as screenAllocate, lbpToUsd, toLbp } from '../../../../packages/shared/src/money.ts'
import type { Pick } from '../../../../packages/fixtures/src/menu.ts'
import { priceOf, quoteLines } from '../../../../packages/fixtures/src/pricing.ts'
import type { Line, Promo } from '../../../../packages/fixtures/src/types.ts'
import { FulfilmentType, Intensity, Portion } from '../../src/generated/prisma/enums.ts'
import { allocate, correction, fromSecondCurrency, quote, toSecondCurrency, unitPrice, type Extra, type Offer, type Quote, type Terms } from '../../src/modules/pricing/pricing.rules.ts'
import { dice } from './random.ts'
import { need, pizzas, screens } from './screens.ts'

const extra = (priceMinor: bigint, more: Partial<Extra> = {}): Extra => ({ priceMinor, quantity: 1, portion: 'WHOLE', intensity: 'NORMAL', ...more })
const offer = (type: Offer['type'], value: bigint, more: Partial<Offer> = {}): Offer => ({ id: `${type} ${value}`, type, value, maxDiscountMinor: null, minSubtotalMinor: 0n, ...more })
const terms = (more: Partial<Terms> = {}): Terms => ({ fulfilment: 'PICKUP', deliveryFeeMinor: 200n, serviceChargeBps: 0, taxBps: 0, pricesIncludeTax: true, tipMinor: 0n, automatic: [], ...more })
const dishes = (...prices: number[]) => prices.map((p) => ({ unitPriceMinor: BigInt(p), quantity: 1 }))
const add = (l: readonly bigint[]) => l.reduce((a, b) => a + b, 0n)

describe('one pizza', () => {
  it.each<[string, bigint, bigint]>([
    ['the size', unitPrice([1400n], []), 1400n],
    ['the dearer half, either way round', unitPrice([1400n, 1650n], []), 1650n],
    ['the first is dearer', unitPrice([1650n, 1400n], []), 1650n],
    ['light costs the same, extra double', unitPrice([1000n], [extra(150n, { intensity: 'LIGHT' }), extra(150n, { intensity: 'EXTRA' })]), 1450n],
    ['a half costs half, rounded up', unitPrice([1000n], [extra(75n, { portion: 'LEFT' })]), 1038n],
    ['twice on one half: each rounded up', unitPrice([1000n], [extra(75n, { portion: 'RIGHT', quantity: 2 })]), 1076n],
    ['extra on one half is one whole', unitPrice([1000n], [extra(75n, { portion: 'LEFT', intensity: 'EXTRA' })]), 1075n],
  ])('%s', (_, is, should) => { expect(is).toBe(should) })
})

describe('offers', () => {
  const total = (lines: number[], more: Partial<Terms>) => { const q = quote(dishes(...lines), terms(more)); return [q.discountMinor, q.totalMinor, q.offers] }
  const ten = offer('PERCENTAGE', 1000n), twenty = offer('PERCENTAGE', 2000n), five = offer('FIXED_AMOUNT', 500n), free = offer('FREE_DELIVERY', 0n)
  it('a percentage rounds half up, once', () => { expect(total([1005, 1000], { code: ten })).toEqual([201n, 1804n, [ten.id]]) })
  it('has a most and a least', () => {
    expect(total([5000], { code: { ...twenty, maxDiscountMinor: 700n } })).toEqual([700n, 4300n, [twenty.id]])
    expect(total([1999], { code: { ...five, minSubtotalMinor: 2000n } })).toEqual([0n, 1999n, []])
    expect(total([2000], { code: { ...five, minSubtotalMinor: 2000n } })).toEqual([500n, 1500n, [five.id]])
  })
  it('one code and one automatic offer, in the better order', () => {
    expect(total([2000], { code: five, automatic: [ten] })).toEqual([700n, 1300n, [ten.id, five.id]]) // the other way round: 650
    expect(total([2000], { code: ten, automatic: [five] })).toEqual([700n, 1300n, [ten.id, five.id]])
    expect(total([2000], { automatic: [ten, twenty, five] })).toEqual([500n, 1500n, [five.id]])
    expect(total([2000], { code: ten, automatic: [twenty] })).toEqual([560n, 1440n, [ten.id, twenty.id]]) // 20 % of what is left, not 30 % together
  })
  it('free delivery is weighed like money', () => {
    expect(total([1000], { fulfilment: 'DELIVERY', automatic: [ten, free] })).toEqual([0n, 1000n, [free.id]])
    expect(total([5000], { fulfilment: 'DELIVERY', automatic: [ten, free] })).toEqual([500n, 4700n, [ten.id]])
  })
  it('never more than the dishes cost: delivery, tax and tip stay', () => {
    expect(quote(dishes(300), terms({ fulfilment: 'DELIVERY', code: five, taxBps: 1100, pricesIncludeTax: false, tipMinor: 100n }))).toMatchObject({ discountMinor: 300n, deliveryFeeMinor: 200n, taxMinor: 22n, tipMinor: 100n, totalMinor: 322n })
  })
  it('no codes at a table, but automatic offers', () => { expect(total([2000], { fulfilment: 'DINE_IN', code: five, automatic: [ten] })).toEqual([200n, 1800n, [ten.id]]) })
})

describe('tax, service and a dish taken off', () => {
  it('tax inside changes nothing, tax on top does', () => {
    expect(quote(dishes(1110), terms({ taxBps: 1100 }))).toMatchObject({ taxMinor: 0n, taxIncludedMinor: 110n, totalMinor: 1110n })
    expect(quote(dishes(1110), terms({ taxBps: 1100, pricesIncludeTax: false }))).toMatchObject({ taxMinor: 122n, taxIncludedMinor: 0n, totalMinor: 1232n })
  })
  it('service only at a table, on what the dishes cost', () => {
    expect(quote(dishes(2000), terms({ fulfilment: 'DINE_IN', serviceChargeBps: 1000, automatic: [offer('FIXED_AMOUNT', 500n)] }))).toMatchObject({ serviceChargeMinor: 150n, totalMinor: 1650n })
    expect(quote(dishes(2000), terms({ serviceChargeBps: 1000 })).serviceChargeMinor).toBe(0n)
  })
  it('the discount falls away under its least, but the rest is never dearer than the whole was', () => {
    const t = terms({ automatic: [offer('FIXED_AMOUNT', 1500n, { minSubtotalMinor: 2500n })] }), before = quote(dishes(1000, 1000, 1000), t), after = quote(dishes(1000, 1000), t)
    expect([before.totalMinor, after.totalMinor]).toEqual([1500n, 2000n])
    expect(correction(before.totalMinor, after.totalMinor)).toBe(0n)
    expect(correction(3000n, 2000n)).toBe(1000n)
  })
})

describe('10,000 random baskets', () => {
  const d = dice(11)
  const randomOffer = (id: string): Offer => { const type = d.one(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_DELIVERY'] as const); return { id, type, value: type === 'PERCENTAGE' ? BigInt(d.int(1, 10_000)) : type === 'FIXED_AMOUNT' ? BigInt(d.int(1, 4000)) : 0n, maxDiscountMinor: d.yes(0.3) ? BigInt(d.int(1, 1000)) : null, minSubtotalMinor: BigInt(d.yes() ? 0 : d.int(0, 5000)) } }
  const randomExtra = (): Extra => extra(BigInt(d.int(0, 400)), { quantity: d.int(1, 3), portion: d.one(Object.values(Portion)), intensity: d.one(Object.values(Intensity)) })

  it('the total is its parts, never negative, and the order of things changes nothing', () => {
    const wrong: string[] = []
    for (let n = 0; n < 10_000; n++) {
      const pizzas = Array.from({ length: d.int(0, 6) }, () => ({ sizes: [BigInt(d.int(0, 2500)), ...(d.yes(0.3) ? [BigInt(d.int(0, 2500))] : [])] as [bigint, bigint?], extras: Array.from({ length: d.int(0, 5) }, randomExtra), quantity: d.int(1, 4) }))
      const t = terms({ fulfilment: d.one(Object.values(FulfilmentType)), deliveryFeeMinor: BigInt(d.int(0, 500)), serviceChargeBps: d.int(0, 2000), taxBps: d.int(0, 2500), pricesIncludeTax: d.yes(), tipMinor: BigInt(d.int(0, 500)), automatic: Array.from({ length: d.int(0, 3) }, (_, i) => randomOffer(`auto ${i}`)), ...(d.yes(0.4) ? { code: randomOffer('code') } : {}) })
      const price = (list: typeof pizzas, terms: Terms): Quote => quote(list.map((p) => ({ unitPriceMinor: unitPrice(p.sizes, p.extras), quantity: p.quantity })), terms)
      const q = price(pizzas, t), { offers, totalMinor, ...parts } = q
      const mixed = price(d.mixed(pizzas).map((p) => ({ ...p, extras: d.mixed(p.extras) })), { ...t, automatic: d.mixed(t.automatic) })
      const none = price(pizzas, { ...t, code: undefined, automatic: [] })
      if (totalMinor !== q.subtotalMinor - q.discountMinor + q.deliveryFeeMinor + q.taxMinor + q.tipMinor + q.serviceChargeMinor) wrong.push(`${n}: parts`)
      if ([totalMinor, ...Object.values(parts)].some((x) => x < 0n) || q.discountMinor > q.subtotalMinor || totalMinor < q.tipMinor) wrong.push(`${n}: negative`)
      if (JSON.stringify(Object.values(q).map(String)) !== JSON.stringify(Object.values(mixed).map(String))) wrong.push(`${n}: order`)
      if (totalMinor > none.totalMinor || offers.length > 2) wrong.push(`${n}: offers`)
    }
    expect(wrong).toEqual([])
  })

  it('parts by weight always add up, and nobody is more than one cent off', () => {
    const wrong: number[] = []
    for (let n = 0; n < 10_000; n++) {
      const weights = Array.from({ length: d.int(1, 8) }, () => BigInt(d.int(0, 3000))), total = BigInt(d.int(0, 20_000)), parts = allocate(total, weights), all = add(weights)
      if (add(parts) !== total || (all > 0n && parts.some((p, i) => { const off = p * all - total * (weights[i] ?? 0n); return off <= -all || off >= all }))) wrong.push(n)
    }
    expect(wrong).toEqual([])
  })
})

describe('the same prices as on the screens', () => {
  const d = dice(23), w = screens()
  const extras = need(pizzas[0]).groups.filter((g) => g.halves).flatMap((g) => g.options.map((o) => ({ key: o.key, price: o.priceMinor })))
  const size = (id: string | undefined, code: string) => BigInt(w.products.find((p) => p.id === id)?.variants.find((v) => v.code === code)?.priceMinor ?? 0)
  function basket() {
    const lines: Line[] = [], priced: { unitPriceMinor: bigint; quantity: number }[] = []
    for (let i = d.int(1, 5); i > 0; i--) {
      const p = d.one(pizzas), other = d.yes(0.3) ? d.one(pizzas) : undefined, code = d.one(['S', 'M', 'L'] as const), chosen = d.some(extras, 0.1)
      const choices = chosen.map((x) => ({ key: x.key, portion: d.one(Object.values(Portion)), intensity: d.one(Object.values(Intensity)) })), qty = d.int(1, 3)
      const pick: Pick = { productId: p.id, size: code, choices, removed: [], ...(other ? { other: other.id } : {}) }
      const mine = unitPrice([size(p.id, code), ...(other ? [size(other.id, code)] : [])] as [bigint, bigint?], choices.map((c, k) => extra(BigInt(chosen[k]?.price ?? 0), c)))
      lines.push({ id: String(i), qty, pick }); priced.push({ unitPriceMinor: mine, quantity: qty })
      if (Number(mine) !== priceOf(w, pick)) throw new Error(`One pizza: ${mine} here, ${priceOf(w, pick)} on the screen, ${JSON.stringify(pick)}`)
    }
    return { lines, priced }
  }
  it('10,000 baskets with a tax, a fee and at most one offer', () => {
    expect(extras.length).toBeGreaterThan(20)
    const wrong: unknown[] = []
    for (let n = 0; n < 10_000; n++) {
      const { lines, priced } = basket(), fulfilment = d.one(Object.values(FulfilmentType)), taxPercent = d.int(0, 25), servicePercent = d.int(0, 15), pricesIncludeTax = d.yes(), fee = d.int(0, 500), tip = d.int(0, 300)
      const kind = d.one([undefined, 'PERCENTAGE', 'FIXED_AMOUNT'] as const), value = kind === 'PERCENTAGE' ? d.int(1, 100) : d.int(1, 3000), least = d.int(0, 4000)
      const promo: Promo[] = kind ? [{ id: 'p', name: 'p', type: kind, value, minSubtotalMinor: least, active: true, used: 0 }] : []
      const world = { ...w, promos: promo, settings: { ...w.settings, taxPercent, servicePercent, deliveryFeeMinor: fee, taxMode: pricesIncludeTax ? 'INCLUDED' as const : 'ADDED' as const } }
      const { currency: _, ...screen } = quoteLines(world, lines, { fulfilment, tipMinor: tip })
      const { offers: __, ...here } = quote(priced, terms({ fulfilment, taxBps: taxPercent * 100, serviceChargeBps: servicePercent * 100, pricesIncludeTax, deliveryFeeMinor: BigInt(fee), tipMinor: BigInt(tip), automatic: kind ? [offer(kind, BigInt(kind === 'PERCENTAGE' ? value * 100 : value), { minSubtotalMinor: BigInt(least) })] : [] }))
      if (Object.entries(screen).some(([k, v]) => String(here[k as keyof typeof here]) !== String(v))) wrong.push({ n, screen, here: Object.fromEntries(Object.entries(here).map(([k, v]) => [k, Number(v)])) })
    }
    expect(wrong.slice(0, 3)).toEqual([])
  })
  it('the same parts and the same pounds', () => {
    // The screens divide with decimal numbers. When two remainders are exactly equal, that can give the extra cent to the later one.
    const tie = (total: number, weights: number[], here: string[], there: string[]) => { const all = weights.reduce((a, b) => a + b, 0), off = weights.filter((_, i) => here[i] !== there[i]).map((x) => (total * x) % all); return off.length === 2 && off[0] === off[1] }
    const wrong: unknown[] = [], rate = { rateMicros: 89_500_000_000n, currencyExponent: 2, step: 1000n }
    for (let n = 0; n < 10_000; n++) {
      const total = d.int(0, 20_000), weights = Array.from({ length: d.int(1, 6) }, () => d.int(1, 3000))
      const here = allocate(BigInt(total), weights.map(BigInt)).map(String), there = screenAllocate(total, weights).map(String)
      if (here.join() !== there.join() && !tie(total, weights, here, there)) wrong.push({ total, weights })
      if (Number(toSecondCurrency(BigInt(total), rate)) !== toLbp(total, 89_500) || Number(fromSecondCurrency(BigInt(total) * 1000n, rate)) !== lbpToUsd(total * 1000, 89_500)) wrong.push(total)
    }
    expect(wrong.slice(0, 5)).toEqual([])
  })
})
