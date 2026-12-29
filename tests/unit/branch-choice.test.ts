import { describe, expect, it } from 'vitest'
import { branchOfToken, viewOf, type Address, type World } from '@hbz/fixtures'
import { branchOfAction, nearest, ordersOf, servedBy, visited } from '../../apps/mobile/src/branch/pick'
import { branchAt, tablesByBranch } from '../../apps/table/src/store'
import { evening, must } from './help'

const at = (latitude: number, longitude: number): Address => ({ id: 'a', label: 'Home', line1: 'Street 1', area: '', city: '', inZone: false, latitude, longitude })
const beirut = at(33.8987, 35.5268), tripoli = at(34.437, 35.84), batroun = at(34.2561, 35.6602)
const off = (w: World, id: string): World => ({ ...w, branches: w.branches.map((b) => (b.id === id ? { ...b, active: false } : b)) })
const bring = { fulfilment: 'DELIVERY' as const, branchId: '' }, fetch = { fulfilment: 'PICKUP' as const, branchId: '' }

describe('which branch a guest gets on the phone', () => {
  const w = evening()
  it('delivery follows the address, also when another branch was chosen for pickup', () => {
    expect(servedBy(w, bring, beirut)).toBe('beirut'); expect(servedBy(w, bring, tripoli)).toBe('tripoli')
    expect(servedBy(w, { ...bring, branchId: 'jbeil' }, tripoli)).toBe('tripoli')
  })
  it('where nobody delivers, the menu of the nearest branch shows, for pickup', () => { expect(servedBy(w, bring, batroun)).toBe('jbeil') })
  it('pickup is the chosen branch, otherwise the nearest one', () => {
    expect(servedBy(w, fetch, tripoli)).toBe('tripoli'); expect(servedBy(w, { ...fetch, branchId: 'jbeil' }, tripoli)).toBe('jbeil')
    expect(servedBy(w, fetch)).toBe('beirut')
  })
  it('a branch that is closed for good is never offered, also not when it was chosen before', () => {
    const x = off(w, 'tripoli')
    expect(nearest(x).map((b) => b.id)).not.toContain('tripoli')
    expect(visited(x, 'tripoli', tripoli)).toBe('jbeil'); expect(servedBy(x, bring, tripoli)).toBe('jbeil')
  })
  it('an order is paid, cancelled and rated where it was made; a new one goes to the branch on the screen', () => {
    const o = must(viewOf(w, 'tripoli').orders[0])
    expect(branchOfAction(w, { type: 'order.cancel', id: o.id }, 'beirut')).toBe('tripoli')
    expect(branchOfAction(w, { type: 'demo.set', patch: {} }, 'jbeil')).toBe('jbeil')
  })
  it('my orders come from every branch', () => {
    const ids = ['beirut', 'tripoli', 'jbeil'].map((b) => must(viewOf(w, b).orders[0]).id)
    expect(ordersOf(w, ids).map((o) => o.id)).toEqual(ids)
  })
})
describe('the branch of a table page', () => {
  const w = evening()
  it('every code opens its own branch, and every table is in the list once', () => {
    const groups = tablesByBranch(w)
    expect(groups.map((g) => g.id)).toEqual(['beirut', 'tripoli', 'jbeil'])
    for (const g of groups) for (const t of g.tables) { expect(branchAt(w, t.token, '')).toBe(g.id); expect(branchOfToken(w, t.token)).toBe(g.id) }
    expect(tablesByBranch(off(w, 'jbeil')).map((g) => g.id)).toEqual(['beirut', 'tripoli'])
  })
  it('a party stays in its branch when the code on its table is replaced', () => {
    const s = must(Object.values(viewOf(w, 'tripoli').sessions)[0])
    expect(branchAt(w, 'old-code', s.id)).toBe('tripoli')
  })
})
