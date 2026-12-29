import { describe, expect, it } from 'vitest'
import { createStore, seedWorld, type Storage } from '@hbz/fixtures'
import { must, NOW } from './help'

/** One browser: every window reads the same value and hears about the changes of the others. */
function browser() {
  let value: string | null = null
  const windows = new Set<() => void>()
  const open = (): Storage => {
    let mine: (() => void) | undefined
    return { read: () => value, write: (s) => { value = s; windows.forEach((f) => { if (f !== mine) f() }) }, changed: (cb) => { mine = cb; windows.add(cb); return () => windows.delete(cb) } }
  }
  return { open, raw: () => value, put: (s: string) => { value = s; windows.forEach((f) => f()) } }
}
const now = () => NOW
const newer = () => JSON.stringify({ ...seedWorld(NOW), schema: seedWorld(NOW).schema + 1, onlyInNewVersion: true })
const water = (sessionId: string) => ({ type: 'call.add', sessionId, guestId: 'g0', kind: 'WATER' }) as const

describe('store', () => {
  it('two windows always see the same world, and neither loses the change of the other', () => {
    const b = browser(), A = createStore(b.open(), now), B = createStore(b.open(), now)
    let heard = 0
    B.subscribe(() => heard++)
    A.dispatch({ type: 'table.join', token: 'habibi-1', guestId: 'g0', name: 'Omar' })
    const s = must(B.get().sessions[must(B.get().tables.find((t) => t.token === 'habibi-1')?.sessionId)])
    B.dispatch({ type: 'table.join', token: 'habibi-1', guestId: 'g1', name: 'Lina', code: s.code })
    A.dispatch(water(s.id))
    expect(A.get()).toEqual(B.get())
    expect(must(A.get().sessions[s.id]).guests.map((g) => g.name)).toEqual(['Omar', 'Lina'])
    expect(heard).toBeGreaterThanOrEqual(2)
  })
  it('a refused action writes nothing', () => {
    const b = browser(), A = createStore(b.open(), now), before = b.raw()
    expect(A.dispatch({ type: 'table.join', token: 'nope', guestId: 'g0', name: 'Omar' })).toEqual({ ok: false, code: 'TABLE_INACTIVE' })
    expect(b.raw()).toBe(before)
  })
  it('an old window that is already open never writes over newer data, and keeps working alone', () => {
    const b = browser(), old = createStore(b.open(), now), fresh = newer()
    b.put(fresh)
    expect(old.dispatch({ type: 'table.join', token: 'habibi-1', guestId: 'g0', name: 'Omar' })).toEqual({ ok: true })
    const id = must(old.get().tables.find((t) => t.token === 'habibi-1')?.sessionId)
    expect(old.dispatch(water(id))).toEqual({ ok: true }) // still remembers what it did before
    expect(old.get().calls.some((c) => c.sessionId === id)).toBe(true)
    old.dispatch({ type: 'demo.reset' })
    expect(b.raw()).toBe(fresh)
  })
  it('an old window opened after the new one does not write either', () => {
    const b = browser(), fresh = newer()
    b.put(fresh)
    const old = createStore(b.open(), now)
    old.dispatch({ type: 'demo.set', patch: { speed: 20 } })
    expect(old.get().demo.speed).toBe(20)
    expect(b.raw()).toBe(fresh)
  })
  it('data from before an update, or broken data, starts the evening again', () => {
    for (const bad of [JSON.stringify({ ...seedWorld(NOW), schema: 1 }), '{oops', 'null']) {
      const b = browser()
      b.put(bad)
      expect(createStore(b.open(), now).get().tables).toHaveLength(12)
      expect(JSON.parse(must(b.raw()))).toMatchObject({ schema: seedWorld(NOW).schema })
    }
  })
})
