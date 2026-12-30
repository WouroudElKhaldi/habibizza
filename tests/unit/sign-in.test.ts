import { describe, expect, it } from 'vitest'
import { asksExample, exampleHost } from '../../apps/dashboard/src/lib/example'
import { IDLE, mustLock, tabletLink, tokenIn } from '../../apps/dashboard/src/lib/tablet'

describe('the example beside the real restaurant', () => {
  it('opens only from its own pages and links', () => {
    expect(['/dashboard/demo', '/dashboard/demo/together'].map((p) => asksExample(p, ''))).toEqual([true, true])
    expect(asksExample('/dashboard/till', '?as=cashier')).toBe(true)
    expect([asksExample('/dashboard', ''), asksExample('/dashboard/till', '?branch=jbeil'), asksExample('/dashboard/demographics', '')]).toEqual([false, false, false])
  })
  it('exists only on the computer of the developer', () => expect(['localhost', '127.0.0.1', 'dashboard.example.com', 'localhost.example.com'].map(exampleHost)).toEqual([true, true, false, false]))
})
describe('a tablet of the restaurant', () => {
  const token = 'aB3_-'.repeat(8) + 'xyz'
  it('reads its link, and nothing else', () => {
    expect(tokenIn(new URL(tabletLink('https://staff.example.com', token)).hash)).toBe(token)
    expect(['', '#tablet=', '#tablet=short', `#other=${token}`, `#tablet=${token}<b>`].map(tokenIn)).toEqual(Array(5).fill(undefined))
  })
  it('locks after five minutes, only for who came with a PIN, and never in the kitchen', () => {
    const now = 1_000 * IDLE
    expect([mustLock(now - IDLE - 1, now, false), mustLock(now - IDLE, now, false), mustLock(undefined, now, false), mustLock(0, now, true)]).toEqual([true, false, false, false])
  })
})
