import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { act, billOf, type Action, type ShareMode, type World } from '@hbz/fixtures'
import { halalOfLine, sessionBill } from '../../apps/table/src/data'
import { blank, light, line, must, NOW, refusal, run, served, staffWith, table } from './help'

type Make = Extract<Action, { type: 'share.make' }>
const share = (sessionId: string, guestId: string, shareId: string, o: Partial<Make> = {}): Make => ({ type: 'share.make', sessionId, guestId, shareId, mode: 'FULL', method: 'WHISH', tipMinor: 0, ...o })
const dinner = (w = blank()) => served(w, 3, [line(w, 'margherita', { guestId: 'g0' }), line(w, 'diavola', { guestId: 'g1' }), line(w, 'fattoush', { guestId: 'g2' })])
const item = (w: World, id: string, name: string) => must(billOf(w, id).items.find((i) => i.name[0] === name), name)

describe('joining', () => {
  it('BR-40 the first guest opens the table, the next ones need the code', () => {
    const { world: w, id, session } = table(blank(), 1)
    const join = { type: 'table.join', token: 'habibi-1', guestId: 'new', name: 'Lina' } as const
    expect(refusal(w, join)).toBe('JOIN_CODE_REQUIRED')
    expect(refusal(w, { ...join, code: session(w).code === '1111' ? '2222' : '1111' })).toBe('JOIN_CODE_INVALID')
    const x = run(w, { ...join, code: session(w).code })
    expect(must(x.sessions[id]).guests).toHaveLength(2)
    expect(must(run(x, join).sessions[id]).guests, 'scanning again keeps the seat').toHaveLength(2)
  })
  it('two guests with one name: the second becomes "Omar 2"', () => {
    const { world, session } = table(blank(), 1)
    const x = ['a', 'b'].reduce((w, g) => run(w, { type: 'table.join', token: 'habibi-1', guestId: g, name: 'Omar', code: session(w).code }), world)
    expect(session(x).guests.map((g) => g.name)).toEqual(['Guest 0', 'Omar', 'Omar 2'])
  })
  it('a replaced QR code stops working, and the party that sits there stays', () => {
    const { world, id } = table(blank(), 1), by = staffWith(world, 'owner').id
    const x = run(world, { type: 'table.newQr', by, tableId: must(world.tables[0]).id })
    expect(refusal(x, { type: 'table.join', token: 'habibi-1', guestId: 'z', name: 'Z' })).toBe('TABLE_INACTIVE')
    expect(must(x.sessions[id]).status).toBe('OPEN')
  })
})

describe('basket and rounds', () => {
  const start = () => { const t = table(blank(), 2), l = line(t.world, 'margherita', { guestId: 'g0' }); return { ...t, l, w: run(t.world, { type: 'basket.add', sessionId: t.id, line: l }) } }
  it('409: a basket changed by someone else is not sent, and nobody loses a dish', () => {
    const { w, id, l, session } = start(), seen = session(w).basketVersion
    const changed = run(w, { type: 'basket.set', sessionId: id, guestId: 'g0', lineId: l.id, qty: 2 })
    expect(refusal(changed, { type: 'round.send', sessionId: id, guestId: 'g1', basketVersion: seen })).toBe('CART_VERSION_CONFLICT')
    expect(session(changed).basket).toHaveLength(1)
    expect(run(changed, { type: 'round.send', sessionId: id, guestId: 'g1', basketVersion: session(changed).basketVersion }).orders).toHaveLength(1)
  })
  it('409: two guests press send together: one order, not two', () => {
    const { w, id, session } = start(), send = (guestId: string) => ({ type: 'round.send', sessionId: id, guestId, basketVersion: session(w).basketVersion }) as const
    const x = run(w, send('g0'))
    expect(refusal(x, send('g1'))).toBe('CART_VERSION_CONFLICT')
    expect(x.orders).toHaveLength(1)
  })
  it('a guest changes only their own dishes', () => {
    const { w, id, l } = start()
    expect(refusal(w, { type: 'basket.set', sessionId: id, guestId: 'g1', lineId: l.id, qty: 0 })).toBe('FORBIDDEN')
    expect(refusal(w, { type: 'basket.edit', sessionId: id, guestId: 'g1', line: { ...l, guestId: 'g1' } })).toBe('FORBIDDEN')
  })
  it('an empty basket, a closed kitchen and a pause all refuse the round and keep the basket', () => {
    const { w, id, session, world } = start(), send = { type: 'round.send', sessionId: id, guestId: 'g0', basketVersion: session(w).basketVersion } as const
    expect(refusal(world, { ...send, basketVersion: session(world).basketVersion })).toBe('CART_EMPTY')
    for (const s of [{ paused: true }, { openHour: 0, closeHour: 0 }]) {
      const shut = { ...w, settings: { ...w.settings, ...s } }
      expect(refusal(shut, send)).toBe('BRANCH_CLOSED')
      expect(session(shut).basket).toHaveLength(1)
    }
  })
  it('BR-50 something that ran out while it was in the basket refuses the round', () => {
    const { w, id, session } = start(), by = staffWith(w, 'owner').id
    const x = run(w, { type: 'stock.set', by, key: 'fior-di-latte', off: true })
    expect(refusal(x, { type: 'round.send', sessionId: id, guestId: 'g0', basketVersion: session(x).basketVersion })).toBe('ITEM_UNAVAILABLE')
  })
  it('BR-41 the first round waits for the waiter, the second goes straight to the kitchen', () => {
    const { w, id, session } = start(), by = staffWith(w, 'owner').id
    const send = (x: World) => ({ type: 'round.send', sessionId: id, guestId: 'g0', basketVersion: session(x).basketVersion }) as const
    let x = run(w, send)
    expect(must(x.orders[0]).status).toBe('PENDING')
    x = run(x, { type: 'party.approve', by, sessionId: id }, { type: 'basket.add', sessionId: id, line: line(x, 'ayran', { guestId: 'g1' }) }, send)
    expect(x.orders.map((o) => [o.round, o.status])).toEqual([[2, 'CONFIRMED'], [1, 'CONFIRMED']])
  })
})

describe('paying the table', () => {
  it('BR-43 two guests take the same dish: the second is told, and only one pays it', () => {
    const { world, id } = dinner(), lineId = item(world, id, 'Margherita').lineId, mine = { mode: 'BY_ITEM' as const, items: [{ lineId, splitWith: 1 }] }
    const x = run(world, share(id, 'g0', 's0', mine))
    expect(refusal(x, share(id, 'g1', 's1', mine))).toBe('ITEM_ALREADY_CLAIMED')
  })
  it('BR-43 one dish named twice in one request is still paid once', () => {
    const { world, id } = dinner(), i = item(world, id, 'Margherita')
    const r = act(world, share(id, 'g0', 's0', { mode: 'BY_ITEM', items: [{ lineId: i.lineId, splitWith: 1 }, { lineId: i.lineId, splitWith: 1 }] }), NOW)
    if (r.result.ok) expect(item(r.world, id, 'Margherita').coveredMinor).toBe(i.dueMinor)
    else expect(r.result.code).toBe('ITEM_ALREADY_CLAIMED')
  })
  it('paying twice: the second time is refused and takes no money', () => {
    const { world, id } = dinner(), pay = { type: 'share.paid', sessionId: id, shareId: 's0' } as const
    const x = run(world, share(id, 'g0', 's0'), pay)
    expect(refusal(x, pay)).toBe('ALREADY_PAID')
    expect(x.payments).toHaveLength(1)
    expect(refusal(x, share(id, 'g1', 's1'))).toBe('NOTHING_LEFT_TO_PAY')
    expect(refusal(x, { type: 'share.drop', sessionId: id, shareId: 's0' })).toBe('ALREADY_PAID')
  })
  it('BR-45 a share that was never paid frees its dishes after 10 minutes, not before', () => {
    const { world, id } = dinner(), x = run(world, share(id, 'g0', 's0')), later = (min: number) => refusal(x, share(id, 'g1', 's1'), NOW + min * 60_000)
    expect(later(9)).toBe('NOTHING_LEFT_TO_PAY')
    expect(later(11)).toBe('ACCEPTED')
  })
  it('a pay window left open since before another guest paid never takes the money of others', () => {
    const { world, id } = dinner(), by = staffWith(world, 'cashier').id, own = (dish: string): Partial<Make> => ({ mode: 'BY_ITEM', items: [{ lineId: item(world, id, dish).lineId, splitWith: 1 }] })
    const asked = run(world, { type: 'drawer.open', by, float: { USD: 0, LBP: 0 } }, share(id, 'g0', 'old', { ...own('Margherita'), method: 'CASH_AT_TABLE' }), { type: 'call.add', sessionId: id, guestId: 'g0', kind: 'CASH', shareId: 'old' })
    const later = act(asked, share(id, 'g1', 'new', own('Diavola')), NOW + 11 * 60_000).world
    expect(later.calls.filter((c) => c.kind === 'CASH')).toEqual([])
    expect(refusal(later, { type: 'cash.take', by, sessionId: id, shareId: 'old', tendered: { USD: 20_000, LBP: 0 }, changeIn: 'USD' })).toBe('NOT_FOUND')
    expect(billOf(later, id).paidMinor).toBe(0)
  })
  it('a voided dish leaves the bill, unless someone is already paying for it', () => {
    const { world, id } = dinner(), by = staffWith(world, 'owner').id, order = must(world.orders[0]), i = item(world, id, 'Fattoush')
    const drop = { type: 'line.void', by, orderId: order.id, lineId: i.lineId, reason: 'Dropped' } as const
    expect(billOf(run(world, drop), id).dueMinor).toBe(billOf(world, id).dueMinor - i.dueMinor)
    expect(refusal(run(world, share(id, 'g2', 's', { mode: 'BY_ITEM', items: [{ lineId: i.lineId, splitWith: 1 }] })), drop)).toBe('SHARE_LOCKED')
  })
  it('a gift stays on the bill for nothing, and a discount comes off what is owed', () => {
    const { world, id } = dinner(), by = staffWith(world, 'owner').id, order = must(world.orders[0]), i = item(world, id, 'Fattoush'), before = billOf(world, id).dueMinor
    const given = run(world, { type: 'line.void', by, orderId: order.id, lineId: i.lineId, reason: 'Birthday', gift: true })
    expect([billOf(given, id).dueMinor, item(given, id, 'Fattoush').dueMinor, must(given.orders[0]).lines.some((l) => l.voided)]).toEqual([before - i.dueMinor, 0, false])
    const less = (w: World, amountMinor: number) => ({ type: 'order.discount', by, orderId: must(w.orders[0]).id, amountMinor, reason: 'Waited' }) as const
    const twice = run(given, less(given, 300), less(given, 200))
    expect([billOf(twice, id).dueMinor, billOf(twice, id).adjustedMinor]).toEqual([before - i.dueMinor - 500, 500])
    // What was given stays given when another dish goes.
    const m = item(twice, id, 'Margherita')
    expect(must(run(twice, { type: 'line.void', by, orderId: order.id, lineId: m.lineId, reason: 'Wrong' }).orders[0]).adjustedMinor).toBe(500)
    expect([refusal(world, less(world, before + 1)), refusal(world, { ...less(world, 100), by: staffWith(world, 'waiter').id })]).toEqual(['REFUND_TOO_LARGE', 'FORBIDDEN'])
    const taken = run(world, share(id, 'g0', 's', { mode: 'AMOUNT', amountMinor: before - 100 }))
    expect([refusal(taken, less(taken, 101)), refusal(taken, less(taken, 100))]).toEqual(['REFUND_TOO_LARGE', 'ACCEPTED'])
  })
  it('a cashier closes a table that is paid, but cannot write a bill off', () => {
    const { world, id } = dinner(), by = staffWith(world, 'cashier').id, chef = staffWith(world, 'chef').id, close = { type: 'party.close', by, sessionId: id } as const
    expect(refusal(world, { ...close, reason: 'They left' })).toBe('BILL_NOT_SETTLED')
    const paid = run(world, share(id, 'g0', 's0'), { type: 'share.paid', sessionId: id, shareId: 's0' })
    expect(refusal(paid, { ...close, by: chef })).toBe('FORBIDDEN')
    expect(refusal(paid, close)).toBe('ACCEPTED')
  })
  it('BR-46 the table closes only when nothing is owed, or with a right and a reason', () => {
    const { world, id } = dinner(), waiter = staffWith(world, 'waiter').id, owner = staffWith(world, 'owner').id
    expect(refusal(world, { type: 'party.close', by: waiter, sessionId: id })).toBe('BILL_NOT_SETTLED')
    expect(refusal(world, { type: 'party.close', by: waiter, sessionId: id, reason: 'They left' })).toBe('BILL_NOT_SETTLED')
    expect(refusal(world, { type: 'party.close', by: owner, sessionId: id })).toBe('BILL_NOT_SETTLED')
    expect(refusal(world, { type: 'party.close', by: owner, sessionId: id, reason: 'They left' })).toBe('ACCEPTED')
    const paid = run(world, share(id, 'g0', 's0'), { type: 'share.paid', sessionId: id, shareId: 's0' }, { type: 'party.close', by: waiter, sessionId: id })
    expect(must(paid.tables[0]).sessionId).toBeUndefined()
    expect(refusal(paid, { type: 'call.add', sessionId: id, guestId: 'g0', kind: 'WATER' })).toBe('SESSION_CLOSED')
  })
  it('a party that moves keeps its guests, rounds and bill', () => {
    const { world, id } = dinner(), by = staffWith(world, 'waiter').id, to = must(world.tables[4])
    const x = run(world, { type: 'party.move', by, sessionId: id, tableId: to.id })
    expect(billOf(x, id)).toEqual(billOf(world, id))
    expect([must(x.tables[0]).sessionId, must(x.tables[4]).sessionId, must(x.orders[0]).tableNumber]).toEqual([undefined, id, to.number])
  })

  it('BR-43, BR-44 any table, any mix of ways to pay: the parts add up exactly, dish by dish', () => {
    const modes = fc.constantFrom<ShareMode>('FULL', 'BY_ITEM', 'EQUAL', 'AMOUNT')
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 8 }), fc.array(fc.tuple(fc.constantFrom('margherita', 'diavola', 'fattoush', 'ayran'), fc.integer({ min: 1, max: 4 })), { minLength: 1, maxLength: 12 }),
      fc.constantFrom('INCLUDED' as const, 'ADDED' as const), fc.integer({ min: 0, max: 15 }),
      fc.array(fc.record({ guest: fc.nat(7), mode: modes, dishes: fc.array(fc.nat(11), { minLength: 1, maxLength: 5 }), splitWith: fc.integer({ min: 1, max: 5 }), people: fc.integer({ min: 2, max: 8 }), amountMinor: fc.integer({ min: 1, max: 4000 }), pays: fc.boolean() }), { maxLength: 10 }),
      (guests, dishes, taxMode, servicePercent, steps) => {
        const w = light({ taxMode, servicePercent }), t = served(w, guests, dishes.map(([s, qty], i) => line(w, s, { qty, guestId: 'g' + (i % guests) })))
        let x = t.world
        const due = billOf(x, t.id).dueMinor, order = must(x.orders[0])
        expect(due).toBe(order.quote.totalMinor)
        const check = () => billOf(x, t.id).items.forEach((i) => { expect(i.coveredMinor).toBeLessThanOrEqual(i.dueMinor); expect(i.paidMinor).toBeGreaterThanOrEqual(0) })
        steps.forEach((s, n) => {
          const items = [...new Set(s.dishes.map((d) => order.lines[d % order.lines.length]?.id ?? ''))].map((lineId) => ({ lineId, splitWith: s.splitWith }))
          const r = act(x, share(t.id, 'g' + (s.guest % guests), 'p' + n, { mode: s.mode, items, people: s.people, amountMinor: s.amountMinor }), NOW)
          if (r.result.ok) x = s.pays ? run(r.world, { type: 'share.paid', sessionId: t.id, shareId: 'p' + n }) : r.world
          check()
        })
        for (let g = 0; g < guests; g++) { const r = act(x, share(t.id, 'g' + g, 'last' + g), NOW); if (r.result.ok) x = run(r.world, { type: 'share.paid', sessionId: t.id, shareId: 'last' + g }) }
        const bill = billOf(x, t.id), shares = must(x.sessions[t.id]).shares
        expect(shares.every((s) => s.status === 'PAID' && s.amountMinor > 0 && s.items.reduce((a, i) => a + i.minor, 0) === s.amountMinor)).toBe(true)
        expect(shares.reduce((a, s) => a + s.amountMinor, 0)).toBe(due)
        expect(bill).toMatchObject({ paidMinor: due, remainingMinor: 0, reservedMinor: 0 })
        expect(x.payments.reduce((a, p) => a + p.amountMinor, 0)).toBe(due)
        expect(x.orders.every((o) => o.payment.status === 'CAPTURED')).toBe(true)
      }), { numRuns: 120 })
  })
  it('a dish taken off after someone paid: the bill never goes below zero and never charges twice', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom('margherita', 'diavola', 'fattoush'), fc.integer({ min: 1, max: 3 })), { minLength: 2, maxLength: 6 }), fc.constantFrom('INCLUDED' as const, 'ADDED' as const), fc.nat(5), (dishes, taxMode, which) => {
      const w = light({ taxMode, servicePercent: 7 }), t = served(w, 2, dishes.map(([s, qty]) => line(w, s, { qty, guestId: 'g0' }))), order = must(t.world.orders[0]), by = staffWith(w, 'owner').id
      const first = must(order.lines[0]), gone = must(order.lines[1 + (which % (order.lines.length - 1))])
      let x = run(t.world, share(t.id, 'g0', 'a', { mode: 'BY_ITEM', items: [{ lineId: first.id, splitWith: 1 }] }), { type: 'share.paid', sessionId: t.id, shareId: 'a' }, { type: 'line.void', by, orderId: order.id, lineId: gone.id, reason: 'Burnt' })
      expect(billOf(x, t.id).remainingMinor).toBeGreaterThanOrEqual(0)
      const r = act(x, share(t.id, 'g1', 'b'), NOW)
      if (r.result.ok) x = run(r.world, { type: 'share.paid', sessionId: t.id, shareId: 'b' })
      const b = billOf(x, t.id)
      expect(b.remainingMinor).toBe(0)
      expect(b.paidMinor).toBe(b.dueMinor)
      expect(must(x.orders[0]).payment.status).toBe('CAPTURED')
    }), { numRuns: 100 })
  })
})

describe('what is not halal is said on the bill too', () => {
  const w = served(blank(), 3, [line(blank(), 'margherita', { guestId: 'g0', qty: 2 }), line(blank(), 'prosciutto-rucola', { guestId: 'g1' })]), bill = sessionBill(w.world, w.id)
  it('every dish carries its mark and how many there are', () => expect(bill.items.map((i) => [i.name[0], i.qty, i.halal])).toEqual([['Margherita', 2, { status: 'HALAL' }], ['Prosciutto e rucola', 1, { status: 'NOT_HALAL', because: ['pork'] }]]))
  it('a dish that cannot be looked up is never called halal', () => expect(halalOfLine(undefined)).toEqual({ status: 'NOT_HALAL', because: [] }))
})
