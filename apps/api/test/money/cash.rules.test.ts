import { expect, it } from 'vitest'
import { difference, expected, handOut, mustName, type Cash } from '../../src/modules/cash/cash.rules.ts'

const rate = { rateMicros: 89_500_000_000n, currencyExponent: 2, step: 1_000n }, till = { currency: 'USD', note: 100n, second: { currency: 'LBP', rate } }

it('the drawer holds float + given − handed back − refunds ± movements, in both currencies', () => {
  expect(expected({
    openingFloat: { USD: 5_000n, LBP: 500_000n },
    payments: [{ tendered: { USD: 2_000n, LBP: 0n }, changeGiven: { USD: 300n, LBP: 45_000n } }, { tendered: { LBP: 1_790_000n }, changeGiven: {} }],
    refunds: [{ cashGiven: { USD: 700n, LBP: 31_000n } }],
    movements: [{ type: 'PAY_IN', currency: 'USD', amountMinor: 1_000n }, { type: 'PAY_OUT', currency: 'LBP', amountMinor: 200_000n }, { type: 'DROP', currency: 'USD', amountMinor: 4_000n }],
  })).toEqual({ USD: 3_000n, LBP: 2_014_000n })
})
it('a difference names only what differs, also a currency that one side forgot', () => {
  expect(difference({ USD: 100n, LBP: 5n }, { USD: 100n, LBP: 7n })).toEqual({ LBP: -2n })
  expect(difference({ USD: 0n }, { USD: 0n, LBP: 1_000n })).toEqual({ LBP: -1_000n })
})
it('both currencies must be counted, and no others', () => {
  expect(() => mustName({ USD: 1n, LBP: 0n }, ['USD', 'LBP'], 'countedCash')).not.toThrow()
  for (const wrong of [{ USD: 1n }, { USD: 1n, LBP: 0n, EUR: 0n }, {}] as Cash[]) expect(() => mustName(wrong, ['USD', 'LBP'], 'countedCash')).toThrow()
})
it('hands out dollars first and the rest in pounds, or all in pounds', () => {
  // 7.35 dollars: 7 dollars and 0.35 × 89,500 = 31,325, so 31,000 pounds
  expect(handOut(735n, till)).toEqual({ cash: { USD: 700n, LBP: 31_000n }, kept: 1n })
  expect(handOut(735n, till, true).cash).toEqual({ USD: 0n, LBP: 658_000n })
  expect(handOut(735n, { currency: 'USD', note: 100n })).toEqual({ cash: { USD: 735n }, kept: 0n })
})
it('100,000 random amounts: only real notes, nothing below zero, and rounding is never more than half the smallest note', () => {
  let seed = 7
  const next = (max: number) => { seed = (seed * 48_271) % 2_147_483_647; return seed % max }
  for (let i = 0; i < 100_000; i++) {
    const amount = BigInt(next(50_000)), r = { ...rate, rateMicros: BigInt(1_000 + next(200_000)) * 1_000_000n }, t = { ...till, second: { currency: 'LBP', rate: r } }, { cash: { USD = -1n, LBP = -1n }, kept } = handOut(amount, t, next(2) === 1)
    const half = (1_000n * 100n * 1_000_000n) / r.rateMicros / 2n + 2n
    if (USD < 0n || LBP < 0n || USD % 100n || LBP % 1_000n || kept > half || -kept > half) throw new Error(JSON.stringify([amount, r.rateMicros, USD, LBP, kept].map(String)))
  }
})
