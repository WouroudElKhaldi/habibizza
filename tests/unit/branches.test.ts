import { describe, expect, it } from 'vitest'
import { act, branchFor, branchOfToken, can, createStore, forAllBranches, memoryStorage, planProblem, seedWorld, viewOf, type Address, type World } from '@hbz/fixtures'
import { emptyWorld } from '../../packages/fixtures/src/seed'
import { evening, must, NOW, refusal, run, staffWith } from './help'

const all = evening(), tripoli = viewOf(all, 'tripoli'), jbeil = viewOf(all, 'jbeil'), owner = staffWith(all, 'owner'), named = (n: string) => must(all.staff.find((s) => s.name === n), n)
const store = (first?: string) => { const m = memoryStorage(); if (first) m.write(first); return { m, s: createStore(m, () => NOW) } }

describe('branches', () => {
  it('every branch has its own tables, plan, orders and place, and one menu for all', () => {
    expect(all.branches.map((b) => b.id)).toEqual(['beirut', 'tripoli', 'jbeil'])
    for (const v of [tripoli, jbeil]) {
      expect(v.products).toBe(all.products)
      expect(planProblem(v.plan.floors, v.tables)).toBeUndefined()
      expect(v.orders.length).toBeGreaterThan(4)
      expect([v.settings.latitude, v.settings.addressEn]).not.toEqual([all.settings.latitude, all.settings.addressEn])
    }
    const views = [all, tripoli, jbeil]
    const lists: unknown[][] = [views.flatMap((v) => v.tables.map((t) => t.token)), views.flatMap((v) => v.tables.map((t) => t.id)), views.flatMap((v) => v.orders.map((o) => o.number)), views.flatMap((v) => v.orders.map((o) => o.id))]
    for (const list of lists) expect(new Set(list).size).toBe(list.length)
    expect(branchOfToken(all, must(jbeil.tables[0]).token)).toBe('jbeil')
  })
  it('what happens in one branch stays there; what is for all is seen everywhere', () => {
    const { s } = store(), t = must(s.get('tripoli').tables[0]), before = JSON.stringify(s.get().tables)
    expect(s.get('tripoli')).toBe(s.get('tripoli'))
    expect(s.dispatch({ type: 'table.join', token: t.token, guestId: 'g', name: 'Ali' }, 'tripoli').ok).toBe(true)
    expect(must(s.get('tripoli').tables[0]).sessionId).toBeTruthy()
    expect(JSON.stringify(s.get().tables)).toBe(before)
    expect(s.dispatch({ type: 'settings.save', by: owner.id, patch: { rate: 90000, prepMin: 35 } }, 'tripoli').ok).toBe(true)
    expect([s.get().settings.rate, s.get('jbeil').settings.rate]).toEqual([90000, 90000])
    expect([s.get().settings.prepMin, s.get('tripoli').settings.prepMin]).toEqual([20, 35])
    // A sold-out topping in Beirut is still there in Tripoli.
    s.dispatch({ type: 'stock.set', by: owner.id, key: 'mint', off: true })
    expect([s.get().soldOut.includes('mint'), s.get('tripoli').soldOut.includes('mint')]).toEqual([true, false])
    s.dispatch({ type: 'product.show', by: owner.id, productId: must(all.products[0]).id, on: false }, 'jbeil')
    expect(s.get().hidden).toContain(must(all.products[0]).id)
  })
  it('a restaurant saved before there were branches keeps everything and becomes the first one', () => {
    const { branch: _a, branches: _b, parts: _c, ...old } = { ...seedWorld(NOW), plan: { ...all.plan, version: 77 } }, { m, s } = store(JSON.stringify(old))
    expect(s.get().plan.version).toBe(77)
    for (const k of ['tables', 'orders', 'sessions', 'payments', 'settings', 'products'] as const) expect(s.get()[k]).toEqual(JSON.parse(JSON.stringify(old[k])))
    expect(s.get().branches).toHaveLength(3)
    expect((JSON.parse(must(m.read())) as World).branches).toHaveLength(3)
  })
  it('the owner opens a new branch, and it starts closed with a plan to arrange', () => {
    const w = run(all, { type: 'branch.save', by: owner.id, branch: { id: 'saida', name: ['Saida', 'صيدا'], active: true } }), v = viewOf(w, 'saida')
    expect([v.settings.paused, v.orders.length, v.tables.length]).toEqual([true, 0, 6])
    expect(planProblem(v.plan.floors, v.tables)).toBeUndefined()
    expect(refusal(all, { type: 'branch.save', by: owner.id, branch: { id: 'x', name: ['TRIPOLI', 'ميناء'], active: true } }), 'a name only once').toBe('VALIDATION_FAILED')
    const only = { ...all, branches: all.branches.map((b) => ({ ...b, active: b.id === 'beirut' })) }
    expect(refusal(only, { type: 'branch.save', by: owner.id, branch: { ...must(only.branches[0]), active: false } }), 'one stays open').toBe('VALIDATION_FAILED')
  })
  it('someone from one branch can do nothing in another one, and nothing that counts for all', () => {
    const boss = named('Omar Merhi'), waiter = named('Rana Zock'), tony = named('Tony Akl')
    expect([can(tripoli, waiter.id, 'tables.serve'), can(all, waiter.id, 'tables.serve'), can(jbeil, waiter.id, 'tables.serve')]).toEqual([true, false, false])
    for (const v of [all, tripoli, jbeil]) expect(can(v, owner.id, 'branches.manage')).toBe(true)
    for (const p of forAllBranches) expect(can(tripoli, boss.id, p), p).toBe(false)
    expect(refusal(tripoli, { type: 'settings.save', by: boss.id, patch: { prepMin: 25 } })).toBe('ACCEPTED')
    expect(refusal(tripoli, { type: 'settings.save', by: boss.id, patch: { rate: 1 } })).toBe('FORBIDDEN')
    expect(refusal(tripoli, { type: 'branch.save', by: boss.id, branch: { ...must(all.branches[0]), active: false } })).toBe('FORBIDDEN')
    expect(refusal(tripoli, { type: 'staff.save', by: boss.id, staff: { ...waiter, title: 'Head waiter' } })).toBe('ACCEPTED')
    expect(refusal(tripoli, { type: 'staff.save', by: boss.id, staff: { ...waiter, branches: ['jbeil'] } })).toBe('FORBIDDEN')
    expect(refusal(tripoli, { type: 'staff.save', by: boss.id, staff: { ...tony, title: 'x' } })).toBe('FORBIDDEN')
    expect(refusal(tripoli, { type: 'staff.save', by: boss.id, staff: { ...boss, branches: [] } }), 'not himself into every branch').toBe('FORBIDDEN')
  })
  it('the nearest open branch that reaches the address delivers', () => {
    const at = (latitude: number, longitude: number): Address => ({ id: 'a', label: '', line1: '', area: '', city: '', inZone: false, latitude, longitude })
    expect([branchFor(all, at(33.8987, 35.5268)), branchFor(all, at(34.44, 35.84)), branchFor(all, at(34.12, 35.65)), branchFor(all, at(34.2553, 35.6581))]).toEqual(['beirut', 'tripoli', 'jbeil', undefined])
    const shut = { ...all, branches: all.branches.map((b) => (b.id === 'tripoli' ? { ...b, active: false } : b)) }
    expect(branchFor(shut, at(34.44, 35.84))).toBeUndefined()
  })
  it('the automatic kitchen works in every branch', () => {
    const { s } = store(), p = must(all.products.find((x) => x.slug === 'margherita')), place = { type: 'order.place' as const, id: 'mine', lines: [{ id: 'l', qty: 1, pick: { productId: p.id, size: 'M' as const, choices: [], removed: [] } }], fulfilment: 'PICKUP' as const, contact: { name: 'Yara', phone: '1' }, method: 'CASH_ON_PICKUP' as const, tipMinor: 0, expectedTotalMinor: 1300 }
    expect(s.dispatch(place, 'jbeil')).toEqual({ ok: true })
    let later = NOW
    const w = s.get(); let v = viewOf(w, 'jbeil')
    for (let i = 0; i < 400 && must(v.orders.find((o) => o.id === 'mine')).status === 'PENDING'; i++) { later += 1000; v = act(v, { type: 'demo.tick' }, later).world }
    expect(must(v.orders.find((o) => o.id === 'mine')).status).not.toBe('PENDING')
  })
  it('a world without an example evening also has its branch', () => { expect(emptyWorld().branches).toHaveLength(1) })
})
