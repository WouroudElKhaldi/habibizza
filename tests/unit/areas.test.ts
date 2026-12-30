import { describe, expect, it } from 'vitest'
import { isInside, polygonProblem } from '../../apps/api/src/modules/branches/zones.rules'
import { crosses, fromZones, middleAfter, ringAround, toZones, viewOf, wrongIn, type Area } from '../../apps/dashboard/src/office/areas'

const shop = { latitude: 33.8938, longitude: 35.5018 }
const area = (x: Partial<Area> = {}): Area => ({ key: 'a', name: 'Near', corners: ringAround(shop, 2), fee: '1.50', least: '', freeFrom: '', from: '20', to: '30', ...x })

describe('delivery areas', () => {
  it('a new area is a shape that the server takes, around the restaurant', () => {
    const [z] = toZones([area()])
    expect(polygonProblem(z?.polygon)).toBeUndefined()
    expect(isInside(z?.polygon, shop)).toBe(true)
    expect(isInside(z?.polygon, { latitude: shop.latitude + 0.03, longitude: shop.longitude })).toBe(false)
  })
  it('one more corner in the middle of a side keeps the shape, also after the last corner', () => {
    const { corners } = area()
    for (const i of [0, 7]) expect(polygonProblem(toZones([area({ corners: [...corners.slice(0, i + 1), middleAfter(corners, i), ...corners.slice(i + 1)] })])[0]?.polygon)).toBeUndefined()
  })
  it('notices a line that crosses itself, like the server does', () => {
    const { corners } = area(), swap = (i: number, k: number) => corners.map((p, n) => corners[n === i ? k : n === k ? i : n] ?? p)
    for (const c of [corners, corners.slice(0, 3), swap(0, 1), swap(2, 5), swap(6, 7)]) expect(crosses(c)).toBe(polygonProblem(toZones([area({ corners: c })])[0]?.polygon) !== undefined)
    expect([crosses(corners), crosses(swap(0, 1))]).toEqual([false, true])
  })
  it('the first in the list counts where two overlap, and what is saved comes back the same', () => {
    const sent = toZones([area({ id: '1', key: '1', freeFrom: '25' }), area({ id: '2', key: '2', name: ' Far ', fee: '3' })])
    expect(sent.map((z) => [z.name, z.priority, z.feeMinor, z.minOrderMinor, z.freeOverMinor])).toEqual([['Near', 2, 150, 0, 2500], ['Far', 1, 300, 0, undefined]])
    expect(toZones(fromZones(sent))).toEqual(sent)
  })
  it('says which fields cannot be saved', () => {
    expect([...wrongIn(area())]).toEqual([])
    expect([...wrongIn(area({ name: ' ', fee: '', least: 'x', freeFrom: '-1', from: '0', to: '601' }))]).toEqual(['name', 'fee', 'least', 'freeFrom', 'from', 'to'])
    expect([...wrongIn(area({ from: '30', to: '20' }))]).toEqual(['to'])
  })
  it('the map comes as close as it can and still shows all of it', () => {
    const v = viewOf(ringAround(shop, 5), 600, 400, 256, 9, 19), wide = (10 / 40075 / Math.cos((shop.latitude * Math.PI) / 180)) * 256 * 2 ** v.zoom
    expect(wide).toBeLessThan(400)
    expect(wide * 2).toBeGreaterThan(400)
  })
})
