import { describe, expect, it } from 'vitest'
import { billOf } from '../../../../packages/fixtures/src/world.ts'
import { DomainError } from '../../src/errors.ts'
import { correction, quote, type Terms } from '../../src/modules/pricing/pricing.rules.ts'
import { bill, holds, mayClose, mayTakeOff, newShare, type Ask, type NewShare, type Round, type Share } from '../../src/modules/tables/tables.rules.ts'
import { dice } from './random.ts'
import { screens } from './screens.ts'

const now = new Date('2027-01-10T20:00:00Z'), minutes = (n: number) => new Date(now.getTime() + n * 60_000)
const round = (totalMinor: bigint, dishes: Record<string, number>, more: Partial<Round> = {}): Round => ({ totalMinor, adjustedMinor: 0n, dishes: Object.entries(dishes).map(([id, m]) => ({ id, lineTotalMinor: BigInt(m), voided: false })), ...more })
const share = (guestId: string, items: Record<string, number>, more: Partial<Share> = {}): Share => ({ id: `share of ${guestId}`, guestId, mode: 'BY_ITEM', status: 'LOCKED', lockedUntil: minutes(10), paymentPending: false, items: Object.entries(items).map(([orderItemId, m]) => ({ orderItemId, allocatedMinor: BigInt(m) })), ...more })
const made = (s: NewShare) => ({ ...Object.fromEntries(s.items.map((i) => [i.orderItemId, Number(i.allocatedMinor)])), all: Number(s.amountMinor) })
const ask = (mode: Ask['mode'], more: Partial<Ask> = {}): Ask => ({ guestId: 'me', mode, ...more })
const code = (f: () => unknown) => { try { f(); return 'ok' } catch (e) { if (e instanceof DomainError) return e.code; throw e } }

describe('one bill', () => {
  const taxed = round(3330n, { pizza: 2000, salad: 1000 }) // 11 % on top
  it('every dish carries its part of the tax', () => { expect(bill([taxed], [], now).dishes.map((d) => d.dueMinor)).toEqual([2220n, 1110n]) })
  it('open, being paid, paid', () => {
    expect(bill([taxed], [share('A', { pizza: 2220 }, { status: 'PAID' }), share('B', { salad: 555 })], now)).toMatchObject({ dueMinor: 3330n, paidMinor: 2220n, reservedMinor: 555n, openMinor: 555n, remainingMinor: 1110n, overpaidMinor: 0n })
  })
  it('a discount of one round is not a gift to the other', () => {
    expect(bill([round(500n, { a: 1000 }), round(1000n, { b: 1000 })], [], now).dishes.map((d) => d.dueMinor)).toEqual([500n, 1000n])
  })
  it('a share is kept for 10 minutes, and as long as the payment company has not answered', () => {
    const s = share('A', { pizza: 1 })
    expect([minutes(9.9), minutes(10)].map((t) => holds(s, t))).toEqual([true, false])
    expect(holds({ ...s, paymentPending: true }, minutes(60))).toBe(true)
    expect(holds({ ...s, status: 'PAID' }, minutes(60))).toBe(true)
    expect(holds({ ...s, status: 'CANCELLED', paymentPending: true }, now)).toBe(false)
  })
})

describe('who pays what', () => {
  const one = [round(1000n, { pizza: 1000 })], two = [round(1000n, { pizza: 700, cola: 300 })]
  it('three people, one pizza: the first takes the extra cent', () => {
    const list: Share[] = []
    for (const g of ['A', 'B', 'C']) { const s = newShare(one, list, ask('BY_ITEM', { guestId: g, orderItems: [{ orderItemId: 'pizza', splitWith: 3 }] }), now); list.push(share(g, { pizza: Number(s.amountMinor) })) }
    expect(list.map((s) => s.items[0]?.allocatedMinor)).toEqual([334n, 333n, 333n])
    expect(code(() => newShare(one, list, ask('BY_ITEM', { orderItems: [{ orderItemId: 'pizza' }] }), now))).toBe('NOTHING_LEFT_TO_PAY')
  })
  it('somebody changes their mind: still not a cent is left over', () => {
    const a = share('A', { pizza: 334 }), b = share('B', { pizza: 333 }), again = newShare(one, [a, b], ask('BY_ITEM', { guestId: 'A', orderItems: [{ orderItemId: 'pizza', splitWith: 3 }] }), now)
    expect(again.cancel).toEqual([a.id])
    expect(made(newShare(one, [b, share('A', { pizza: Number(again.amountMinor) })], ask('BY_ITEM', { orderItems: [{ orderItemId: 'pizza', splitWith: 3 }] }), now)).all + 333 + Number(again.amountMinor)).toBe(1000)
  })
  it('equal parts, an amount, everything', () => {
    expect(made(newShare(two, [], ask('EQUAL', { people: 3 }), now))).toEqual({ pizza: 334, all: 334 })
    expect(made(newShare(two, [share('A', { pizza: 334 }, { mode: 'EQUAL' }), share('B', { pizza: 333 }, { mode: 'EQUAL' })], ask('EQUAL', { people: 3 }), now))).toEqual({ pizza: 33, cola: 300, all: 333 })
    expect(made(newShare(two, [], ask('AMOUNT', { amountMinor: 800n }), now))).toEqual({ pizza: 700, cola: 100, all: 800 })
    expect(made(newShare(two, [], ask('AMOUNT', { amountMinor: 99_999n }), now)).all).toBe(1000)
    expect(made(newShare(two, [share('A', { cola: 300 }, { status: 'PAID' })], ask('FULL'), now))).toEqual({ pizza: 700, all: 700 })
  })
  it('what ran out of time is free again', () => {
    const late = share('A', { pizza: 700 }, { lockedUntil: minutes(-1) })
    expect(newShare(two, [late], ask('BY_ITEM', { orderItems: [{ orderItemId: 'pizza' }] }), now)).toMatchObject({ cancel: [late.id], amountMinor: 700n })
  })
  it.each<[string, () => unknown, string]>([
    ['a dish of somebody else', () => newShare(two, [share('A', { pizza: 700 })], ask('BY_ITEM', { orderItems: [{ orderItemId: 'pizza' }] }), now), 'ITEM_ALREADY_CLAIMED'],
    ['a dish that is not here', () => newShare(two, [], ask('BY_ITEM', { orderItems: [{ orderItemId: 'soup' }] }), now), 'NOT_FOUND'],
    ['no dish', () => newShare(two, [], ask('BY_ITEM', { orderItems: [] }), now), 'NOTHING_LEFT_TO_PAY'],
    ['twice the same dish counts once', () => { expect(made(newShare(two, [], ask('BY_ITEM', { orderItems: [{ orderItemId: 'cola' }, { orderItemId: 'cola' }] }), now)).all).toBe(300) }, 'ok'],
    ['nothing', () => newShare(two, [], ask('AMOUNT', { amountMinor: 0n }), now), 'VALIDATION_FAILED'],
    ['less than nothing', () => newShare(two, [], ask('AMOUNT', { amountMinor: -5n }), now), 'VALIDATION_FAILED'],
    ['equal parts for one', () => newShare(two, [], ask('EQUAL', { people: 1 }), now), 'VALIDATION_FAILED'],
    ['split with half a person', () => newShare(two, [], ask('BY_ITEM', { orderItems: [{ orderItemId: 'pizza', splitWith: 1.5 }] }), now), 'VALIDATION_FAILED'],
    ['a new share while my payment is on its way', () => newShare(two, [share('me', { cola: 300 }, { paymentPending: true })], ask('FULL'), now), 'SHARE_LOCKED'],
    ['take off a dish that is being paid', () => mayTakeOff('pizza', [share('A', { pizza: 1 })], now), 'SHARE_LOCKED'],
    ['take off a dish that is free again', () => mayTakeOff('pizza', [share('A', { pizza: 1 })], minutes(11)), 'ok'],
    ['close with money owed', () => mayClose(bill(two, [share('A', { pizza: 700 })], now), false), 'BILL_NOT_SETTLED'],
    ['write off without a reason', () => mayClose(bill(two, [], now), true, ' '), 'BILL_NOT_SETTLED'],
    ['write off', () => mayClose(bill(two, [], now), true, 'They left'), 'ok'],
    ['close when all is paid', () => mayClose(bill(two, [share('A', { pizza: 700, cola: 300 }, { status: 'PAID' })], now), false), 'ok'],
  ])('%s', (_, f, answer) => { expect(code(f)).toBe(answer) })
})

describe('a dish taken off', () => {
  // 10 + 10, a fixed 5 off: 7.50 each. A has paid.
  const paid = share('A', { a: 750 }, { status: 'PAID' }), after = (adjustedMinor: bigint) => round(1500n, { a: 1000, b: 1000 }, { adjustedMinor, dishes: [{ id: 'a', lineTotalMinor: 1000n, voided: false }, { id: 'b', lineTotalMinor: 1000n, voided: true }] })
  it('what was paid above the new total goes back, not to the other round', () => {
    expect(bill([after(1000n), round(400n, { c: 400 })], [paid], now)).toMatchObject({ overpaidMinor: 250n, openMinor: 400n, remainingMinor: 400n })
  })
  it('what somebody paid keeps its price, the open dishes carry the difference', () => {
    const r = round(2400n, { a: 1000, b: 1000, c: 1000 }, { adjustedMinor: 1000n, dishes: ['a', 'b', 'c'].map((id) => ({ id, lineTotalMinor: 1000n, voided: id === 'c' })) })
    expect(bill([r], [share('A', { a: 800 }, { status: 'PAID' })], now)).toMatchObject({ dueMinor: 1400n, openMinor: 600n, overpaidMinor: 0n })
  })
})

describe('10,000 random tables', () => {
  const d = dice(47), modes = ['FULL', 'BY_ITEM', 'EQUAL', 'AMOUNT'] as const
  /** Rounds priced by the real rules, with what a kitchen does to them. */
  function party() {
    const terms = (): Terms => ({ fulfilment: 'DINE_IN', deliveryFeeMinor: 0n, serviceChargeBps: d.one([0, 0, 1000]), taxBps: d.one([0, 1100]), pricesIncludeTax: d.yes(), tipMinor: 0n, automatic: d.yes(0.6) ? [{ id: 'x', type: d.one(['PERCENTAGE', 'FIXED_AMOUNT', 'FIXED_AMOUNT'] as const), value: BigInt(d.int(1, 4000)), maxDiscountMinor: null, minSubtotalMinor: BigInt(d.int(0, 3000)) }] : [] })
    const priced = Array.from({ length: d.int(1, 3) }, (_, r) => ({ t: terms(), dishes: Array.from({ length: d.int(1, 4) }, (_, i) => ({ id: `${r}.${i}`, lineTotalMinor: BigInt(d.int(1, 3000)), voided: false })) }))
    const total = (x: (typeof priced)[number]) => quote(x.dishes.filter((k) => !k.voided).map((k) => ({ unitPriceMinor: k.lineTotalMinor, quantity: 1 })), x.t).totalMinor
    const first = priced.map(total)
    return { rounds: (): Round[] => priced.map((x, i) => ({ totalMinor: first[i] ?? 0n, adjustedMinor: correction(first[i] ?? 0n, total(x)), dishes: x.dishes })), dishes: priced.flatMap((x) => x.dishes) }
  }
  it('whatever people do, the parts add up to the bill to the last cent and no dish is paid twice', () => {
    const wrong: string[] = [], count = { takenOff: 0, refunds: 0, expired: 0, asked: 0 }
    for (let n = 0; n < 10_000; n++) {
      const p = party()
      let shares: Share[] = []
      const check = (what: string) => {
        const b = bill(p.rounds(), shares, now), sum = p.rounds().reduce((a, r) => a + r.totalMinor - r.adjustedMinor, 0n), reservedOver = b.dueMinor - sum
        if (b.dishes.some((x) => x.coveredMinor > x.dueMinor || x.dueMinor < 0n)) wrong.push(`${n} ${what}: a dish is covered twice`)
        if (b.paidMinor + b.reservedMinor + b.openMinor !== b.dueMinor || b.dueMinor < sum || (b.openMinor > 0n && reservedOver < 0n)) wrong.push(`${n} ${what}: the parts do not add up`)
        return b
      }
      const ask = (mode: Ask['mode'], guestId: string) => {
        count.asked++
        const open = bill(p.rounds(), shares, now).dishes
        try {
          const s = newShare(p.rounds(), shares, { guestId, mode, people: d.int(2, 5), amountMinor: BigInt(d.int(1, 4000)), orderItems: d.some(open, 0.5).map((x) => ({ orderItemId: x.id, splitWith: d.int(1, 3) })) }, now)
          shares = [...shares.filter((x) => !s.cancel.includes(x.id)), { id: `${n}:${shares.length}:${guestId}:${count.asked}`, guestId, mode, status: d.yes(0.6) ? 'PAID' : 'LOCKED', lockedUntil: minutes(d.yes(0.8) ? 10 : -1), paymentPending: d.yes(0.1), items: s.items }]
          if (s.amountMinor !== s.items.reduce((a, i) => a + i.allocatedMinor, 0n)) wrong.push(`${n}: the amount is not its items`)
        } catch (e) { if (!(e instanceof DomainError)) throw e }
      }
      for (let k = d.int(1, 6); k > 0; k--) {
        ask(d.one(modes), d.one(['A', 'B', 'C', 'D']))
        for (const dish of d.some(p.dishes, 0.3)) if (!dish.voided && code(() => mayTakeOff(dish.id, shares, now)) === 'ok') { dish.voided = true; count.takenOff++ }
        check(`step ${k}`)
      }
      // At the end everybody who still holds something pays, and one guest takes the rest.
      count.expired += shares.filter((s) => !holds(s, now)).length
      shares = shares.filter((s) => holds(s, now)).map((s) => ({ ...s, status: 'PAID' as const }))
      ask('FULL', 'last')
      shares = shares.map((s) => ({ ...s, status: 'PAID' as const }))
      const b = check('end'), sum = p.rounds().reduce((a, r) => a + r.totalMinor - r.adjustedMinor, 0n), paid = shares.reduce((a, s) => a + s.items.reduce((x, i) => x + i.allocatedMinor, 0n), 0n)
      if (paid !== sum + b.overpaidMinor || b.remainingMinor !== 0n) wrong.push(`${n}: paid ${paid}, bill ${sum}, back ${b.overpaidMinor}, left ${b.remainingMinor}`)
      if (b.overpaidMinor > 0n) count.refunds++
    }
    expect(wrong.slice(0, 5)).toEqual([])
    // The hard cases really happened.
    expect(Object.values(count).every((x) => x > 100), JSON.stringify(count)).toBe(true)
  })
  it('the same bill as on the screens', () => {
    const w = screens(), wrong: unknown[] = []
    for (let n = 0; n < 10_000; n++) {
      const p = party(), rounds = p.rounds(), shares: Share[] = []
      for (const g of ['A', 'B']) try { const s = newShare(rounds, shares, { guestId: g, mode: 'BY_ITEM', orderItems: d.some(p.dishes, 0.4).map((x) => ({ orderItemId: x.id, splitWith: d.int(1, 2) })) }, now); shares.push({ id: g, guestId: g, mode: 'BY_ITEM', status: d.yes() ? 'PAID' : 'LOCKED', lockedUntil: minutes(10), paymentPending: false, items: s.items }) } catch (e) { if (!(e instanceof DomainError)) throw e }
      const world = { ...w, sessions: { s: { shares: shares.map((s) => ({ status: s.status, tipMinor: 0, items: s.items.map((i) => ({ lineId: i.orderItemId, minor: Number(i.allocatedMinor) })) })) } }, orders: rounds.map((r) => ({ sessionId: 's', status: 'CONFIRMED', quote: { totalMinor: Number(r.totalMinor) }, lines: r.dishes.map((x) => ({ id: x.id, totalMinor: Number(x.lineTotalMinor) })) })) } as unknown as Parameters<typeof billOf>[0]
      const here = bill(rounds, shares, now), screen = billOf(world, 's')
      const same = Number(here.dueMinor) === screen.dueMinor && Number(here.paidMinor) === screen.paidMinor && Number(here.reservedMinor) === screen.reservedMinor && Number(here.remainingMinor) === screen.remainingMinor
      // One cent may sit on another dish: the screens divide with decimal numbers, see pricing.test.ts.
      if (!same || here.dishes.some((x, i) => Math.abs(Number(x.dueMinor) - (screen.items[i]?.dueMinor ?? -9)) > 1)) wrong.push({ n, here: here.dishes.map((x) => Number(x.dueMinor)), screen: screen.items.map((x) => x.dueMinor) })
    }
    expect(wrong.slice(0, 3)).toEqual([])
  })
})
