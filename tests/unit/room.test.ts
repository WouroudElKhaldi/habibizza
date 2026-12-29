import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { translator } from '@hbz/shared'
import type { Floor, Spot } from '@hbz/fixtures'
import { areaName, firstScale, fitScale, hold, nextOf, seatsText, spotAt, ZOOM, zoomIn } from '../../apps/mobile/src/room/view'

const spot = (o: Partial<Spot>): Spot => ({ id: 's', kind: 'KITCHEN', x: 100, y: 100, w: 200, h: 100, turn: 0, ...o })
const floor = (...spots: Spot[]): Floor => ({ id: 'f', name: ['Floor', 'طابق'], w: 1600, h: 1000, spots })

describe('the restaurant plan on the phone', () => {
  it('you can never lose the room, at any size and any zoom', () => {
    fc.assert(fc.property(fc.double({ min: -1e5, max: 1e5, noNaN: true }), fc.integer({ min: 100, max: 20_000 }), fc.integer({ min: 200, max: 900 }), fc.double({ min: ZOOM.min, max: ZOOM.max, noNaN: true }), (at, room, view, scale) => {
      const c = hold(at, room, view, scale), from = c - view / 2 / scale, to = c + view / 2 / scale
      expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(room)
      // Behind a wall there is only a small edge, or the room is in the middle.
      if (room * scale > view) { expect(from * scale).toBeGreaterThanOrEqual(-24.01); expect((to - room) * scale).toBeLessThanOrEqual(24.01) }
      expect(hold(c, room, view, scale)).toBeCloseTo(c, 6)
    }))
  })
  it('the whole floor fits, and the first look fills the window', () => {
    const room = { w: 1600, h: 1000 }, view = { w: 335, h: 370 }, fit = fitScale(room, view), first = firstScale(room, view)
    expect(room.w * fit).toBeLessThan(view.w); expect(room.h * fit).toBeLessThan(view.h)
    expect(room.h * first).toBeCloseTo(view.h, 6)
    expect(firstScale({ w: 300, h: 10_000 }, view), 'a corridor is not blown up').toBe(ZOOM.near)
  })
  it('zoom has two ends', () => { expect(zoomIn(1, 100)).toBe(ZOOM.max); expect(zoomIn(0.03, 0.001)).toBe(ZOOM.min) })

  it('a small table is easy to hit, and goes before the area under it', () => {
    const table = spot({ id: 't', kind: 'TABLE', tableId: 'x', x: 500, y: 500, w: 40, h: 40 }), f = floor(table, spot({ id: 'z', kind: 'ZONE', x: 400, y: 400, w: 400, h: 400 }))
    expect(spotAt(f, 565, 520, 100)?.id).toBe('t')
    expect(spotAt(f, 565, 520, 40)?.id).toBe('z')
    expect(spotAt(f, 10, 10, 100)).toBeUndefined()
  })
  it('between two tables the nearer one is meant', () => {
    const f = floor(spot({ id: 'a', kind: 'TABLE', x: 0, y: 0, w: 40, h: 40 }), spot({ id: 'b', kind: 'TABLE', x: 60, y: 0, w: 40, h: 40 }))
    expect(spotAt(f, 45, 20, 120)?.id).toBe('a'); expect(spotAt(f, 56, 20, 120)?.id).toBe('b')
  })
  it('a turned place is hit where it is drawn', () => {
    const f = floor(spot({ turn: 90 })) // stands now from 150 to 250 and from 50 to 250
    expect(spotAt(f, 200, 60, 0)?.id).toBe('s'); expect(spotAt(f, 110, 150, 0)).toBeUndefined()
  })
  it('walls and plants cannot be pressed, unless they have a name', () => {
    expect(spotAt(floor(spot({ kind: 'WALL' })), 200, 150, 0)).toBeUndefined()
    expect(spotAt(floor(spot({ kind: 'PLANT', name: ['The old olive tree', 'الزيتونة'] })), 200, 150, 0)?.id).toBe('s')
  })
  it('pressing again visits every place, the nearest one first', () => {
    const at = (id: string) => ({ spot: { id } }), steady = [at('ground'), at('first'), at('roof')], seen: string[] = []
    let now: string | undefined
    for (let i = 0; i < 4; i++) { now = nextOf([at('first'), at('ground'), at('roof')], steady, now)?.spot.id; seen.push(now ?? '') }
    expect(seen).toEqual(['first', 'roof', 'ground', 'first'])
    expect(nextOf([], [])).toBeUndefined()
  })
  it('the name of an area is not hidden behind the entrance', () => {
    const z = spot({ id: 'z', kind: 'ZONE', x: 0, y: 0, w: 1000, h: 800 }), door = spot({ id: 'e', kind: 'ENTRANCE', x: 400, y: 740, w: 200, h: 60 })
    expect(areaName(floor(z), z, 200, 80)).toBe('bottom'); expect(areaName(floor(z, door), z, 200, 80)).toBe('top')
    expect(areaName(floor(z, door, spot({ x: 400, y: 0 })), z, 200, 80)).toBe('middle')
    const full = [door, spot({ x: 400, y: 0 }), spot({ x: 400, y: 350 })]
    expect(areaName(floor(z, ...full), z, 200, 80), 'a corner, when the middle is full').toBe('left')
    expect(areaName(floor(z, ...full, spot({ x: 0, y: 700 })), z, 200, 80)).toBe('right')
  })
  it('counts seats in both languages', () => {
    const en = translator('en'), ar = translator('ar')
    expect([1, 2].map((n) => seatsText(n, en))).toEqual(['1 seat', '2 seats'])
    expect([1, 2, 4, 11, 100, 103].map((n) => seatsText(n, ar))).toEqual(['مقعد واحد', 'مقعدان', '4 مقاعد', '11 مقعدًا', '100 مقعد', '103 مقاعد'])
  })
})
