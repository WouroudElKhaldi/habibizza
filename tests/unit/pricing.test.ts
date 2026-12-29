import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { priceOf, quoteLines, type Promo, type Settings, type World } from '@hbz/fixtures'
import { blank, line, productId } from './help'

const w = blank()
const set = (patch: Partial<Settings>): World => ({ ...w, settings: { ...w.settings, ...patch } })
const dine = { fulfilment: 'DINE_IN' } as const
const price = (slug: string, o: Parameters<typeof line>[2] = {}) => priceOf(w, line(w, slug, o).pick)
const add = (key: string, portion: 'WHOLE' | 'LEFT' | 'RIGHT' = 'WHOLE', intensity: 'LIGHT' | 'NORMAL' | 'EXTRA' = 'NORMAL') => ({ choices: [{ key, portion, intensity }] })

describe('price of one pizza', () => {
  it('sizes', () => expect([price('margherita', { size: 'S' }), price('margherita'), price('margherita', { size: 'L' })]).toEqual([1000, 1300, 1700]))
  it('half and half costs as much as the dearer pizza', () => {
    const mix = { other: productId(w, 'prosciutto-rucola') }
    expect(price('margherita', mix)).toBe(1750)
    expect(price('prosciutto-rucola', { other: productId(w, 'margherita') })).toBe(1750)
  })
  it('extra is double, light costs the same, a half costs half', () => {
    expect(price('margherita', add('mushrooms'))).toBe(1500)
    expect(price('margherita', add('mushrooms', 'WHOLE', 'EXTRA'))).toBe(1700)
    expect(price('margherita', add('mushrooms', 'WHOLE', 'LIGHT'))).toBe(1500)
    expect(price('margherita', add('mushrooms', 'LEFT'))).toBe(1400)
    expect(price('margherita', add('mushrooms', 'RIGHT', 'EXTRA'))).toBe(1500)
  })
  it('its own crust is free, another one costs its difference, taking things off changes nothing', () => {
    expect(price('margherita', { crust: 'neapolitan-soft' })).toBe(1300)
    expect(price('margherita', { crust: 'gluten-free' })).toBe(1550)
    expect(price('margherita', { removed: ['fresh-basil'] })).toBe(1300)
  })
})

describe('quote', () => {
  const two = [line(w, 'margherita'), line(w, 'ayran', { qty: 2 })] // 18.00
  it('tax inside the price: the guest pays the menu price', () => {
    const q = quoteLines(set({ taxMode: 'INCLUDED', taxPercent: 11 }), two, dine)
    expect(q).toMatchObject({ subtotalMinor: 1800, taxMinor: 0, taxIncludedMinor: 178, totalMinor: 1800 })
  })
  it('tax on top: it is added once and nothing is called included', () => {
    const q = quoteLines(set({ taxMode: 'ADDED', taxPercent: 11 }), two, dine)
    expect(q).toMatchObject({ subtotalMinor: 1800, taxMinor: 198, taxIncludedMinor: 0, totalMinor: 1998 })
  })
  it('service is only for tables, delivery only for delivery', () => {
    const s = set({ servicePercent: 10, taxPercent: 0 })
    expect(quoteLines(s, two, dine)).toMatchObject({ serviceChargeMinor: 180, deliveryFeeMinor: 0, totalMinor: 1980 })
    expect(quoteLines(s, two, { fulfilment: 'DELIVERY' })).toMatchObject({ serviceChargeMinor: 0, deliveryFeeMinor: 200, totalMinor: 2000 })
    expect(quoteLines(s, two, { fulfilment: 'PICKUP' })).toMatchObject({ serviceChargeMinor: 0, deliveryFeeMinor: 0, totalMinor: 1800 })
  })
  it('BR-47 a code does not work at a table, the automatic offer does', () => {
    const big = [line(w, 'margherita', { qty: 4 })] // 52.00
    expect(quoteLines(w, big, { ...dine, code: 'HABIBI' }).discountMinor).toBe(520)
    expect(quoteLines(w, big, { fulfilment: 'PICKUP', code: 'HABIBI' }).discountMinor).toBe(820)
  })
  it('the lines of a quote always add up to its total, and the total is never negative', () => {
    const slugs = w.products.map((p) => p.slug)
    fc.assert(fc.property(
      fc.array(fc.tuple(fc.constantFrom(...slugs), fc.integer({ min: 1, max: 20 })), { maxLength: 8 }), fc.constantFrom('INCLUDED' as const, 'ADDED' as const), fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 20 }),
      fc.constantFrom('DELIVERY' as const, 'PICKUP' as const, 'DINE_IN' as const), fc.integer({ min: 0, max: 2000 }), fc.constantFrom(undefined, 'HABIBI', 'WASSEL', 'nope'),
      (dishes, taxMode, taxPercent, servicePercent, fulfilment, tipMinor, code) => {
        const q = quoteLines(set({ taxMode, taxPercent, servicePercent }), dishes.map(([s, qty]) => line(w, s, { qty })), { fulfilment, tipMinor, code })
        expect(q.totalMinor).toBe(q.subtotalMinor - q.discountMinor + q.deliveryFeeMinor + q.serviceChargeMinor + q.taxMinor + q.tipMinor)
        for (const [k, v] of Object.entries(q)) if (typeof v === 'number') expect(Number.isInteger(v) && v >= 0, k).toBe(true)
      }), { numRuns: 300 })
  })
})

describe('offers together (BR-07)', () => {
  const offer = (id: string, o: Partial<Promo>): Promo => ({ id, name: id, type: 'PERCENTAGE', value: 0, minSubtotalMinor: 0, active: true, used: 0, ...o })
  const off = (promos: Promo[], fulfilment: 'PICKUP' | 'DELIVERY' = 'PICKUP') => { const w = { ...blank(), promos }; return quoteLines(w, [line(w, 'margherita')], { fulfilment, code: 'X' }) }
  it('the second percentage counts on what is left, in the better order', () => {
    const q = off([offer('a', { value: 50 }), offer('b', { value: 50, code: 'X' })])
    expect(q.discountMinor).toBe(q.subtotalMinor - Math.round(q.subtotalMinor / 4))
    const mixed = off([offer('a', { type: 'FIXED_AMOUNT', value: 200 }), offer('b', { value: 50, code: 'X' })])
    expect(mixed.discountMinor).toBe(Math.floor(mixed.subtotalMinor / 2 + 0.5) + 200)
  })
  it('free delivery wins when it is worth more than the percentage', () => {
    const promos = [offer('a', { value: 1 }), offer('b', { type: 'FREE_DELIVERY' })]
    expect(off(promos, 'DELIVERY')).toMatchObject({ deliveryFeeMinor: 0, discountMinor: 0 })
    expect(off(promos).discountMinor).toBeGreaterThan(0)
  })
})
