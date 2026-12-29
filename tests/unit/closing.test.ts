import { billOf, transitions, type OrderStatus, type World } from '@hbz/fixtures'
import { describe, expect, it } from 'vitest'
import { evening, line, must, refusal, run, served, staffWith, table } from './help'

const onKitchenScreen = (w: World, id: string) => w.orders.filter((o) => o.sessionId === id && ['CONFIRMED', 'PREPARING', 'READY'].includes(o.status))
const pizza = () => evening().products.filter((p) => p.base.crust).slice(0, 2).map((p) => p.slug)

describe('closing a table', () => {
  it('takes unfinished dishes off the kitchen when a bill is written off, and keeps the bill', () => {
    const [a, b] = pizza(), t = served(evening(), 2, [line(evening(), must(a)), line(evening(), must(b))])
    const owner = staffWith(t.world, 'owner').id, before = billOf(t.world, t.id)
    expect(onKitchenScreen(t.world, t.id)).toHaveLength(1)
    expect(refusal(t.world, { type: 'party.close', by: owner, sessionId: t.id })).toBe('BILL_NOT_SETTLED')
    const w = run(t.world, { type: 'party.close', by: owner, sessionId: t.id, reason: 'Guests left' })
    expect(onKitchenScreen(w, t.id)).toHaveLength(0)
    expect(billOf(w, t.id).dueMinor).toBe(before.dueMinor)
    const o = must(w.orders.find((x) => x.sessionId === t.id))
    expect(o.lines.every((l) => l.stage === 'SERVED')).toBe(true)
    // Every step in the history is one the order rules allow.
    o.history.slice(1).forEach((h, i) => expect(transitions[must(o.history[i]).status as OrderStatus]).toContain(h.status))
  })

  it('drops a round nobody approved', () => {
    const t = table(evening(), 1), owner = staffWith(t.world, 'owner').id
    let w = run(t.world, { type: 'basket.add', sessionId: t.id, line: line(evening(), must(pizza()[0])) })
    w = run(w, (y) => ({ type: 'round.send', sessionId: t.id, guestId: 'g0', basketVersion: t.session(y).basketVersion }))
    w = run(w, { type: 'party.close', by: owner, sessionId: t.id, reason: 'Nobody sits here' })
    expect(must(w.orders.find((x) => x.sessionId === t.id)).status).toBe('CANCELLED')
  })
})
