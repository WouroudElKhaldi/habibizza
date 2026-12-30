import { describe, expect, it } from 'vitest'
import { act, billOf, can, drawerExpected, nextStages, permissionList, permissionsOf, quoteLines, type Action, type Order, type World } from '@hbz/fixtures'
import { toLbp } from '@hbz/shared'
import { blank, evening, line, must, NOW, productId, refusal, roleOf, run, staffWith } from './help'

type Place = Extract<Action, { type: 'order.place' }>
const home = { id: 'a', label: 'Home', line1: 'Street 1', area: 'Hamra', city: 'Beirut', inZone: true }
function place(w: World, o: Partial<Place> = {}): Place {
  const lines = o.lines ?? [line(w, 'margherita')], fulfilment = o.fulfilment ?? 'PICKUP'
  return { type: 'order.place', id: 'o1', lines, fulfilment, contact: { name: 'Omar', phone: '+96170000000' }, method: 'CASH_ON_PICKUP', tipMinor: 0, expectedTotalMinor: quoteLines(w, lines, { fulfilment, tipMinor: o.tipMinor, code: o.code }).totalMinor, ...(fulfilment === 'DELIVERY' ? { address: home } : {}), ...o }
}
const order = (w: World, id = 'o1'): Order => must(w.orders.find((o) => o.id === id), id)
const owner = (w: World) => staffWith(w, 'owner').id

describe('ordering', () => {
  it('AC-09 the same order sent twice is one order', () => { const w = blank(), a = place(w); expect(run(w, a, a).orders).toHaveLength(1) })
  it('closed or paused: refused now, accepted for later', () => {
    for (const s of [{ paused: true }, { openHour: 0, closeHour: 0 }]) {
      const w = { ...blank(), settings: { ...blank().settings, ...s } }
      expect(refusal(w, place(w))).toBe('BRANCH_CLOSED')
      expect(refusal(w, place(w, { scheduledFor: NOW + 3_600_000 }))).toBe('ACCEPTED')
    }
  })
  it('a price that changed is never charged silently', () => {
    const w = blank(), a = place(w), p = must(w.products.find((x) => x.slug === 'margherita'))
    const dearer = run(w, { type: 'product.save', by: owner(w), product: { ...p, variants: p.variants.map((v) => ({ ...v, priceMinor: v.priceMinor + 100 })) } })
    expect(refusal(dearer, a)).toBe('PRICE_CHANGED')
  })
  it('delivery: outside the zone, too small, wrong code', () => {
    const w = blank(), small = [line(w, 'ayran')]
    expect(refusal(w, place(w, { fulfilment: 'DELIVERY', address: { ...home, inZone: false } }))).toBe('OUT_OF_ZONE')
    // The pin on the map decides, not what the phone says.
    expect(refusal(w, place(w, { fulfilment: 'DELIVERY', address: { ...home, inZone: true, latitude: 34.2553, longitude: 35.6581 } }))).toBe('OUT_OF_ZONE')
    expect(refusal(w, place(w, { fulfilment: 'DELIVERY', lines: small }))).toBe('BELOW_MINIMUM')
    expect(refusal(w, place(w, { code: 'NOPE' }))).toBe('COUPON_INVALID')
  })
  it('BR-32 a customer cancels until the first dish is in the oven', () => {
    let w = blank(); w = run(w, place(w), { type: 'order.accept', by: owner(w), id: 'o1', minutes: 20 })
    expect(refusal(w, { type: 'order.cancel', id: 'o1' })).toBe('ACCEPTED')
    const baking = run(w, { type: 'line.stage', by: owner(w), orderId: 'o1', lineId: must(order(w).lines[0]).id, stage: 'OVEN' })
    expect(refusal(baking, { type: 'order.cancel', id: 'o1' })).toBe('ORDER_NOT_CANCELLABLE')
  })
  it('BR-52 the order follows its slowest dish, and a stage is never skipped', () => {
    let w = blank(); w = run(w, place(w, { lines: [line(w, 'margherita'), line(w, 'ayran')] }), { type: 'order.accept', by: owner(w), id: 'o1', minutes: 20 })
    const [pizza, drink] = order(w).lines.map((l) => l.id), step = (lineId: string | undefined, stage: 'OVEN' | 'SLICE' | 'PACK' | 'READY') => ({ type: 'line.stage', by: owner(w), orderId: 'o1', lineId: must(lineId), stage }) as const
    expect(refusal(w, step(pizza, 'READY'))).toBe('ORDER_STATE_INVALID')
    expect(nextStages(w, must(order(w).lines[1]), NOW).on).toBe('READY') // a drink has no oven
    w = run(w, step(drink, 'READY')); expect(order(w).status).toBe('PREPARING')
    w = run(w, step(pizza, 'OVEN'), step(pizza, 'SLICE'), step(pizza, 'PACK'), step(pizza, 'READY')); expect(order(w).status).toBe('READY')
  })
})

describe('paying an order', () => {
  const online = () => { const w = blank(); return run(w, place(w, { method: 'WHISH', tipMinor: 200 })) }
  it('AC-08 the same payment message twice takes the money once', () => {
    const w = run(online(), { type: 'order.pay', id: 'o1', result: 'CAPTURED' }, { type: 'order.pay', id: 'o1', result: 'CAPTURED' })
    expect(w.payments).toHaveLength(1)
    expect(must(w.payments[0]).amountMinor + must(w.payments[0]).tipMinor).toBe(order(w).quote.totalMinor)
  })
  it('a failed payment can be tried again; a late "failed" does not undo a payment', () => {
    const failed = run(online(), { type: 'order.pay', id: 'o1', result: 'FAILED' })
    expect([order(failed).status, failed.payments.length]).toEqual(['PAYMENT_FAILED', 0])
    const paid = run(failed, { type: 'order.pay', id: 'o1', result: 'CAPTURED' }, { type: 'order.pay', id: 'o1', result: 'FAILED' })
    expect([order(paid).status, order(paid).payment.status]).toEqual(['PENDING', 'CAPTURED'])
  })
  it('the restaurant does not accept an order whose online payment is still open', () => { const w = online(); expect(refusal(w, { type: 'order.accept', by: owner(w), id: 'o1', minutes: 20 })).toBe('ORDER_STATE_INVALID') })
  it('edge case: money that arrives after the order was cancelled goes back by itself', () => {
    for (const method of ['WHISH', 'WHISH_QR'] as const) {
      const w = blank(), x = run(w, place(w, { method }), { type: 'order.cancel', id: 'o1' })
      const late = run(x, method === 'WHISH' ? { type: 'order.pay', id: 'o1', result: 'CAPTURED' } : { type: 'qr.confirm', by: owner(w), orderId: 'o1' })
      expect([order(late).status, order(late).payment.status], method).toEqual(['REFUNDED', 'REFUNDED'])
      expect(must(late.payments[0]).refundedMinor).toBe(order(late).quote.totalMinor)
    }
  })
  it('a paid order that is rejected is refunded in full, tip included', () => {
    const w = run(online(), { type: 'order.pay', id: 'o1', result: 'CAPTURED' }), x = run(w, { type: 'order.reject', by: owner(w), id: 'o1', reason: 'Oven' })
    expect(order(x).status).toBe('REFUNDED')
    expect(must(x.payments[0]).refundedMinor).toBe(order(x).quote.totalMinor)
  })
  it('a manager closes the drawer that somebody forgot, never the own one', () => {
    const w = blank(), by = owner(w), who = must(w.staff.find((s) => s.id !== by && can(w, s.id, 'payments.take') && !can(w, s.id, 'refunds.approve'))).id
    const open = run(w, { type: 'drawer.open', by: who, float: { USD: 5000, LBP: 0 } }, { type: 'drawer.open', by, float: { USD: 0, LBP: 0 } }), id = (s: string) => must(open.drawers.find((d) => d.staffId === s)).id, shut = (by: string, id: string) => act(open, { type: 'drawer.closeFor', by, id, counted: { USD: 4000, LBP: 0 }, reason: 'Went home' }, 0)
    expect([shut(who, id(by)), shut(by, id(by)), shut(by, id(who))].map((x) => x.result.ok)).toEqual([false, false, true])
  })
  it('cash: needs an open drawer, refuses too little, never pays twice, and the drawer matches', () => {
    const start = blank(), by = owner(start), w = run(start, place(start)), due = order(w).quote.totalMinor, rate = w.settings.rate
    const take = (USD: number, LBP = 0, changeIn: 'USD' | 'LBP' = 'USD') => ({ type: 'cash.take', by, orderId: 'o1', tendered: { USD, LBP }, changeIn }) as const
    expect(refusal(w, take(due))).toBe('NO_OPEN_SHIFT')
    const open = run(w, { type: 'drawer.open', by, float: { USD: 5000, LBP: 0 } })
    expect(refusal(open, take(due - 100))).toBe('AMOUNT_TOO_LOW')
    expect(refusal(open, take(0, toLbp(due, rate)))).toBe('ACCEPTED')
    const paid = run(open, take(due + 700))
    expect(must(paid.payments[0])).toMatchObject({ amountMinor: due, change: { USD: 700, LBP: 0 } })
    expect(must(paid.drawers[0]).moves.at(-1)?.cash).toEqual({ USD: due, LBP: 0 })
    expect(refusal(paid, take(due))).toBe('ALREADY_PAID')
  })
  it('cash is not taken for an order that was cancelled', () => {
    const w = blank(), by = owner(w), x = run(w, place(w), { type: 'drawer.open', by, float: { USD: 0, LBP: 0 } }, { type: 'order.cancel', id: 'o1' })
    expect(refusal(x, { type: 'cash.take', by, orderId: 'o1', tendered: { USD: 5000, LBP: 0 }, changeIn: 'USD' })).toBe('ORDER_STATE_INVALID')
  })
})

describe('found by the rules of the server', () => {
  it('an order waiting for our own QR code is not accepted before someone saw the money', () => {
    const w = blank(), by = owner(w), x = run(w, place(w, { method: 'WHISH_QR' })), yes = { type: 'order.accept', by, id: 'o1', minutes: 20 } as const
    expect(refusal(x, yes)).toBe('ORDER_STATE_INVALID')
    expect(refusal(run(x, { type: 'qr.confirm', by, orderId: 'o1' }), yes)).toBe('ACCEPTED')
  })
  it('BR-32 a failed payment is tried again or ends by itself after 15 minutes', () => {
    const w = blank(), x = run(w, place(w, { method: 'WHISH' }), { type: 'order.pay', id: 'o1', result: 'FAILED' })
    expect(refusal(x, { type: 'order.cancel', id: 'o1' })).toBe('ORDER_NOT_CANCELLABLE')
    const at = (min: number) => order(act(x, { type: 'demo.tick' }, NOW + min * 60_000).world).status
    expect([at(14), at(16)]).toEqual(['PAYMENT_FAILED', 'CANCELLED'])
  })
  it('only a dish at a table is served', () => {
    const w = blank(), by = owner(w), x = run(w, place(w, { lines: [line(w, 'ayran')] }), { type: 'order.accept', by, id: 'o1', minutes: 20 }), l = must(order(x).lines[0])
    const ready = run(x, { type: 'line.stage', by, orderId: 'o1', lineId: l.id, stage: 'READY' })
    expect(nextStages(ready, must(order(ready).lines[0]), NOW).on).toBeUndefined()
    expect(refusal(ready, { type: 'line.stage', by, orderId: 'o1', lineId: l.id, stage: 'SERVED' })).toBe('ORDER_STATE_INVALID')
  })
  it('a sauce chosen before the second half is not written on the order', () => {
    const w = blank(), l = line(w, 'margherita', { other: productId(w, 'diavola') }), x = run(w, place(w, { lines: [{ ...l, pick: { ...l.pick, sauce: 'garlic-olive-oil' } }] }))
    expect(must(order(x).lines[0]).pick.sauce).toBeUndefined()
  })
})

describe('cash that goes back', () => {
  const sold = () => { const w = blank(), by = owner(w), x = run(w, place(w), { type: 'drawer.open', by, float: { USD: 5000, LBP: 0 } }), due = order(x).quote.totalMinor; return { by, due, w: run(x, { type: 'cash.take', by, orderId: 'o1', tendered: { USD: due, LBP: 0 }, changeIn: 'USD' }) } }
  it('leaves the drawer of the person who asked, else of the one who agrees, else it is refused', () => {
    const { by, due, w } = sold(), boss = must(w.staff.find((s) => s.id !== by && can(w, s.id, 'refunds.approve'))).id, ask = { type: 'refund.ask', by, paymentId: must(w.payments[0]).id, amountMinor: 300, reason: 'Cold pizza' } as const
    const yes = (z: World) => ({ type: 'refund.decide', by: boss, id: must(z.refunds[0]).id, ok: true }) as const
    const a = run(w, ask, yes)
    expect(drawerExpected(must(a.drawers[0]))).toEqual({ USD: 5000 + due - 300, LBP: 0 })
    const shut = run(w, ask, { type: 'drawer.close', by, counted: { USD: 5000 + due, LBP: 0 } })
    expect(refusal(shut, yes(shut))).toBe('NO_OPEN_SHIFT')
    const b = run(shut, { type: 'drawer.open', by: boss, float: { USD: 1000, LBP: 0 } }, yes)
    expect(b.drawers.map((d) => [d.staffId === boss, drawerExpected(d).USD])).toEqual([[true, 700], [false, 5000 + due]])
  })
  it('a cancelled order gives back only what is left, or leaves a line when the drawer was counted', () => {
    const { by, due, w } = sold(), stopped = { type: 'order.stop', by, id: 'o1', reason: 'Oven broke' } as const
    expect(drawerExpected(must(run(w, stopped).drawers[0]))).toEqual({ USD: 5000, LBP: 0 })
    const late = run(w, { type: 'drawer.close', by, counted: { USD: 5000 + due, LBP: 0 } }, stopped)
    expect(drawerExpected(must(late.drawers[0])).USD).toBe(5000 + due)
    expect(late.audit.some((x) => x.what === 'Cash to give back by hand')).toBe(true)
  })
})

describe('refunds need two people', () => {
  const setup = () => {
    const w = evening(), p = must(w.payments.find((x) => x.status === 'CAPTURED' && x.amountMinor > 1000 && !x.refundedMinor)), a = owner(w), b = must(w.staff.find((s) => s.id !== a && can(w, s.id, 'refunds.approve'))).id
    const ask = (amountMinor: number) => ({ type: 'refund.ask', by: a, paymentId: p.id, amountMinor, reason: 'Cold pizza' }) as const
    return { w, p, a, b, ask, all: p.amountMinor + p.tipMinor, paid: (x: World) => must(x.payments.find((y) => y.id === p.id)) }
  }
  it('nobody approves their own request, not even the owner', () => {
    const { w, a, b, ask, paid } = setup(), x = run(w, ask(500)), id = must(x.refunds[0]).id
    expect(refusal(x, { type: 'refund.decide', by: a, id, ok: true })).toBe('SAME_PERSON')
    const y = run(x, { type: 'refund.decide', by: b, id, ok: true })
    expect(paid(y).refundedMinor).toBe(500)
    expect(refusal(y, { type: 'refund.decide', by: b, id, ok: true })).toBe('ORDER_STATE_INVALID')
  })
  it('never more than was paid, counting requests that still wait', () => {
    const { w, b, ask, all, paid } = setup()
    expect([refusal(w, ask(all + 1)), refusal(w, ask(0)), refusal(w, ask(-5))]).toEqual(['REFUND_TOO_LARGE', 'REFUND_TOO_LARGE', 'REFUND_TOO_LARGE'])
    const x = run(w, ask(all - 100))
    expect(refusal(x, ask(101))).toBe('REFUND_TOO_LARGE')
    const y = run(x, ask(100), (z) => ({ type: 'refund.decide', by: b, id: must(z.refunds[0]).id, ok: true }), (z) => ({ type: 'refund.decide', by: b, id: must(z.refunds[1]).id, ok: true }))
    expect(paid(y)).toMatchObject({ refundedMinor: all, status: 'REFUNDED' })
  })
  it('a denied request gives nothing back and frees the amount', () => {
    const { w, b, ask, all, paid } = setup(), x = run(w, ask(all), (z) => ({ type: 'refund.decide', by: b, id: must(z.refunds[0]).id, ok: false }))
    expect(paid(x).refundedMinor).toBe(0)
    expect(refusal(x, ask(all))).toBe('ACCEPTED')
  })
})

describe('permissions', () => {
  type StaffAction = Extract<Action, { by: string }>
  const w = evening(), by = '', any = { by, id: 'x', orderId: 'x', lineId: 'x', sessionId: 'x', tableId: 'x', productId: 'x', reason: 'x', name: 'x' }, cash = { USD: 1, LBP: 0 }
  // The type makes this list complete: a new staff action without a line here does not compile.
  const every: { [K in StaffAction['type']]: Extract<StaffAction, { type: K }> } = {
    'staff.order': { ...any, type: 'staff.order', lines: [], fulfilment: 'PICKUP', contact: { name: '', phone: '' } }, 'order.accept': { ...any, type: 'order.accept', minutes: 1 }, 'order.reject': { ...any, type: 'order.reject' }, 'order.stop': { ...any, type: 'order.stop' }, 'order.handover': { ...any, type: 'order.handover' },
    'line.void': { ...any, type: 'line.void' }, 'order.discount': { ...any, type: 'order.discount', amountMinor: 1 }, 'line.stage': { ...any, type: 'line.stage', stage: 'OVEN' }, 'stock.set': { ...any, type: 'stock.set', key: 'mushrooms', off: true }, 'product.stock': { ...any, type: 'product.stock', off: true },
    'party.open': { ...any, type: 'party.open' }, 'party.approve': { ...any, type: 'party.approve' }, 'party.move': { ...any, type: 'party.move' }, 'party.close': { ...any, type: 'party.close' }, 'guest.add': { ...any, type: 'guest.add' }, 'call.done': { ...any, type: 'call.done' },
    'cash.take': { ...any, type: 'cash.take', tendered: cash, changeIn: 'USD' }, 'qr.confirm': { ...any, type: 'qr.confirm' }, 'drawer.open': { ...any, type: 'drawer.open', float: cash }, 'drawer.move': { ...any, type: 'drawer.move', kind: 'IN', cash, note: '' }, 'drawer.closeFor': { ...any, type: 'drawer.closeFor', counted: cash }, 'drawer.close': { ...any, type: 'drawer.close', counted: cash },
    'delivery.assign': { ...any, type: 'delivery.assign', riderId: 'x' }, 'delivery.step': { ...any, type: 'delivery.step', step: 'ARRIVED' }, 'product.save': { ...any, type: 'product.save', product: must(w.products[0]) }, 'product.show': { ...any, type: 'product.show', on: false }, 'catalogue.import': { ...any, type: 'catalogue.import', names: [] },
    'promo.save': { ...any, type: 'promo.save', promo: must(w.promos[0]) }, 'settings.save': { ...any, type: 'settings.save', patch: {} }, 'look.draft': { ...any, type: 'look.draft', look: w.look.draft }, 'look.publish': { ...any, type: 'look.publish' }, 'look.back': { ...any, type: 'look.back' },
    'role.save': { ...any, type: 'role.save', role: must(w.roles[0]) }, 'role.delete': { ...any, type: 'role.delete' }, 'staff.save': { ...any, type: 'staff.save', staff: must(w.staff[0]) }, 'staff.shift': { ...any, type: 'staff.shift', on: true }, 'branch.save': { ...any, type: 'branch.save', branch: must(w.branches[0]) }, 'table.save': { ...any, type: 'table.save', table: must(w.tables[0]) }, 'table.newQr': { ...any, type: 'table.newQr' }, 'plan.save': { ...any, type: 'plan.save', version: w.plan.version, floors: w.plan.floors, tables: w.tables },
    'refund.ask': { ...any, type: 'refund.ask', paymentId: 'x', amountMinor: 1 }, 'refund.decide': { ...any, type: 'refund.decide', ok: true }, 'refund.done': { ...any, type: 'refund.done', reference: 'x' },
  }
  const nobody = { ...staffWith(w, 'owner'), id: 'nobody', roleIds: [], overrides: [] }, gone = { ...staffWith(w, 'owner'), id: 'gone', status: 'SUSPENDED' as const }
  const crowd: World = { ...w, staff: [...w.staff, nobody, gone] }
  it.each(Object.values(every))('$type: refused without the right, when suspended and for a stranger', (a) => {
    for (const who of ['nobody', 'gone', 'stranger']) expect(refusal(crowd, { ...a, by: who }), who).toBe('FORBIDDEN')
    expect(refusal(crowd, { ...a, by: owner(w) }), 'the owner may').not.toBe('FORBIDDEN')
  })
  it('a personal "deny" beats every role, and an exception ends on its date', () => {
    const s = staffWith(w, 'manager'), withRule = (o: { effect: 'ALLOW' | 'DENY'; until?: number }) => ({ ...w, staff: w.staff.map((x) => (x.id === s.id ? { ...x, overrides: [{ permission: 'orders.adjust', ...o }] } : x)) })
    expect(can(withRule({ effect: 'DENY' }), s.id, 'orders.adjust')).toBe(false)
    expect(can(withRule({ effect: 'DENY', until: 1 }), s.id, 'orders.adjust')).toBe(true)
  })
  it('nobody gives away a right they do not have, and there is always an owner', () => {
    const o = staffWith(w, 'owner'), ownerRole = roleOf(w, 'owner'), manager = must(w.staff.find((s) => s.status === 'ACTIVE' && can(w, s.id, 'staff.manage') && !s.roleIds.includes(ownerRole.id)), 'a manager')
    expect(['PRIVILEGE_ESCALATION', 'FORBIDDEN']).toContain(refusal(w, { type: 'staff.save', by: manager.id, staff: { ...manager, roleIds: [...manager.roleIds, ownerRole.id] } }))
    expect(refusal(w, { type: 'staff.save', by: manager.id, staff: { ...manager, id: 'new', roleIds: [ownerRole.id] } })).toBe('PRIVILEGE_ESCALATION')
    const only = { ...w, staff: w.staff.map((s) => (s.id === o.id ? s : { ...s, roleIds: s.roleIds.filter((r) => r !== ownerRole.id) })) }
    expect(refusal(only, { type: 'staff.save', by: o.id, staff: { ...o, status: 'SUSPENDED' } })).toBe('LAST_OWNER')
    expect(refusal(w, { type: 'role.delete', by: o.id, id: ownerRole.id })).toBe('LAST_OWNER')
  })
  it('nobody can change the access of the owner, and the owner can change everyone', () => {
    const o = staffWith(w, 'owner'), ownerRole = roleOf(w, 'owner'), m = staffWith(w, 'manager'), all = permissionList.map((p) => p.key)
    // Even a manager who was given every single permission.
    const strong: World = { ...w, roles: w.roles.map((r) => (r.key === 'manager' ? { ...r, permissions: all } : r)) }
    for (const change of [{ email: 'other@example.com' }, { name: 'X' }, { status: 'SUSPENDED' as const }, { roleIds: [roleOf(w, 'waiter').id] }, { overrides: [{ permission: 'roles.manage', effect: 'DENY' as const }] }]) expect(refusal(strong, { type: 'staff.save', by: m.id, staff: { ...o, ...change } })).toBe('FORBIDDEN')
    expect(refusal(strong, { type: 'role.save', by: m.id, role: { ...ownerRole, permissions: ['roles.manage'] } })).toBe('FORBIDDEN')
    expect(refusal(strong, { type: 'staff.save', by: m.id, staff: { ...m, roleIds: [ownerRole.id] } })).toBe('LAST_OWNER')
    // Whatever is stored, the owner has everything.
    expect(permissionsOf({ ...w, roles: w.roles.map((r) => (r.key === 'owner' ? { ...r, permissions: [] } : r)), staff: w.staff.map((s) => (s.id === o.id ? { ...s, overrides: [{ permission: 'payments.read', effect: 'DENY' as const }, { permission: 'roles.manage', effect: 'DENY' as const }] } : s)) }, o.id)).toEqual(new Set(all))
    for (const s of w.staff.filter((x) => x.id !== o.id)) expect(refusal(w, { type: 'staff.save', by: o.id, staff: { ...s, roleIds: [roleOf(w, 'waiter').id], status: 'SUSPENDED' } }), s.name).toBe('ACCEPTED')
    for (const r of w.roles.filter((x) => x.key !== 'owner')) expect(refusal(w, { type: 'role.save', by: o.id, role: { ...r, permissions: all } }), r.name).toBe('ACCEPTED')
    expect(refusal(w, { type: 'staff.save', by: o.id, staff: { ...o, name: 'New name' } })).toBe('ACCEPTED')
  })
  it('every permission a role uses exists in the list the owner sees', () => {
    const known = new Set(permissionList.map((p) => p.key))
    expect(w.roles.flatMap((r) => r.permissions).filter((p) => !known.has(p))).toEqual([])
  })
})

describe('the demo evening', () => {
  it('starts with the stories the owner is shown', () => {
    const w = evening(), at = (n: string) => must(w.sessions[must(w.tables.find((t) => t.number === n)?.sessionId, 'table ' + n)])
    const bill = billOf(w, at('7').id)
    expect(at('7').guests.map((g) => g.name)).toEqual(['Lina', 'Omar', 'Sara', 'Ziad'])
    expect(bill.paidMinor).toBeGreaterThan(0)
    expect(bill.paidMinor + bill.reservedMinor).toBeLessThan(bill.dueMinor)
    expect(at('3').approved).toBe(false)
  })
  it('is built quickly enough for a first visit', async () => {
    const { seedWorld } = await import('@hbz/fixtures'), t = performance.now()
    seedWorld(NOW)
    expect(performance.now() - t).toBeLessThan(1000)
  })
})
