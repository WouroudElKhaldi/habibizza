import { DomainError } from '../../errors.ts'
import { fromSecondCurrency, toSecondCurrency, type Rate } from '../pricing/pricing.rules.ts'

/** Notes per currency, in minor units. Pounds have none, so there it is whole pounds. */
export type Cash = Record<string, bigint>
export const toText = (c: Cash) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, String(v)]))
export const toCash = (json: unknown): Cash => Object.fromEntries(Object.entries((json ?? {}) as Record<string, string>).map(([k, v]) => [k, BigInt(v)]))

export type Drawer = {
  openingFloat: Cash
  payments: readonly { tendered: Cash; changeGiven: Cash }[]
  refunds: readonly { cashGiven: Cash }[]
  movements: readonly { type: 'PAY_IN' | 'PAY_OUT' | 'DROP'; currency: string; amountMinor: bigint }[]
}
/** What must be inside (AC-21): float + given − handed back − refunds ± movements, each currency for itself. */
export function expected(d: Drawer): Cash {
  const out: Cash = { ...d.openingFloat }, add = (c: Cash, sign: bigint) => { for (const [k, v] of Object.entries(c)) out[k] = (out[k] ?? 0n) + sign * v }
  for (const p of d.payments) { add(p.tendered, 1n); add(p.changeGiven, -1n) }
  for (const r of d.refunds) add(r.cashGiven, -1n)
  for (const m of d.movements) add({ [m.currency]: m.amountMinor }, m.type === 'PAY_IN' ? 1n : -1n)
  return out
}
/** Counted minus expected, only where they differ. */
export function difference(counted: Cash, should: Cash): Cash {
  return Object.fromEntries([...new Set([...Object.keys(counted), ...Object.keys(should)])].map((k): [string, bigint] => [k, (counted[k] ?? 0n) - (should[k] ?? 0n)]).filter(([, v]) => v !== 0n))
}
/** Every currency of the till must be named, also when there is none of it: a forgotten one hides a loss. */
export function mustName(cash: Cash, currencies: readonly string[], field: string) {
  const wrong = [...currencies.filter((c) => !(c in cash)).map((c) => ({ field: `${field}.${c}`, rule: 'required' })), ...Object.keys(cash).filter((c) => !currencies.includes(c)).map((c) => ({ field: `${field}.${c}`, rule: 'currency' }))]
  if (wrong.length) throw new DomainError('VALIDATION_FAILED', { fields: wrong })
}

/** `note`: the smallest note of our own currency, 1 dollar. The second one is in `rate`, or missing when the restaurant takes only its own. */
export type Till = { currency: string; note: bigint; second?: { currency: string; rate: Rate } | undefined }
/**
 * Hands out an amount: notes of our currency first and the rest in the second one, or all in the second one.
 * `kept` is what rounding left in the drawer, in our cents; below zero the restaurant gave a little more.
 */
export function handOut(amount: bigint, till: Till, allInSecond = false): { cash: Cash; kept: bigint } {
  const { second } = till
  // Without a second currency there is nothing smaller to give, so the exact amount is written down.
  if (!second) return { cash: { [till.currency]: amount }, kept: 0n }
  const own = allInSecond ? 0n : (amount / till.note) * till.note, rest = toSecondCurrency(amount - own, second.rate)
  return { cash: { [till.currency]: own, [second.currency]: rest }, kept: amount - own - fromSecondCurrency(rest, second.rate) }
}
