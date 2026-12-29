import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { allocate, formatMoney, lbpToUsd, splitEqually, toLbp } from '@hbz/shared'

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
const cents = fc.integer({ min: 0, max: 5_000_000 })

describe('money', () => {
  it('BR-44 parts always add up to the total, whatever the weights', () => {
    fc.assert(fc.property(cents, fc.array(fc.integer({ min: 0, max: 100_000 }), { minLength: 1, maxLength: 30 }), (total, weights) => {
      const parts = allocate(total, weights)
      expect(parts).toHaveLength(weights.length)
      expect(sum(parts)).toBe(total)
      expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true)
    }), { numRuns: 1000 })
  })
  it('BR-44 no part is a full cent away from its fair share', () => {
    fc.assert(fc.property(cents, fc.array(fc.integer({ min: 1, max: 100_000 }), { minLength: 1, maxLength: 30 }), (total, weights) => {
      const all = sum(weights)
      allocate(total, weights).forEach((p, i) => expect(Math.abs(p - (total * (weights[i] ?? 0)) / all)).toBeLessThan(1.000001))
    }), { numRuns: 500 })
  })
  it('BR-43 equal parts differ by at most one cent and the first person takes the extra', () => {
    expect(splitEqually(1000, 3)).toEqual([334, 333, 333])
    fc.assert(fc.property(cents, fc.integer({ min: 1, max: 20 }), (total, people) => {
      const parts = splitEqually(total, people)
      expect(sum(parts)).toBe(total)
      expect([...parts].sort((a, b) => b - a)).toEqual(parts)
      expect((parts[0] ?? 0) - (parts.at(-1) ?? 0)).toBeLessThanOrEqual(1)
    }))
  })
  it('nothing to weigh by: the whole amount stays in one place', () => expect(allocate(700, [0, 0])).toEqual([700, 0]))
  it('writes whole minor units, never a rounded number', () => {
    expect(formatMoney(5)).toBe('$0.05')
    expect(formatMoney(123456789)).toBe('$1,234,567.89')
    expect(formatMoney(-250)).toBe('−$2.50')
    expect(formatMoney(1_522_000, 'LBP')).toBe('LBP 1,522,000')
    expect(formatMoney(1_522_000, 'LBP', 'ar')).toBe('ل.ل 1,522,000')
  })
  it('pounds are rounded to the 1,000 note and are never worth more than half a note off', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 200_000 }), fc.integer({ min: 1_000, max: 150_000 }), (usd, rate) => {
      const lbp = toLbp(usd, rate)
      expect(lbp % 1000).toBe(0)
      expect(Math.abs(lbp - (usd * rate) / 100)).toBeLessThanOrEqual(500)
      expect(lbpToUsd(lbp, rate)).toBeLessThanOrEqual(usd + Math.ceil(50_000 / rate))
    }))
  })
})
