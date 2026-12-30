import { describe, expect, it } from 'vitest'
import { branchFor } from '../../src/modules/branches/branches.rules.ts'
import { deliveryOf, feeOf, isInside, polygonProblem, whoDelivers, type Reach, type Zone } from '../../src/modules/branches/zones.rules.ts'
import { dice } from './random.ts'

const area = (...points: [number, number][]) => ({ type: 'Polygon', coordinates: [[...points, points[0]]] })
const box = (x: number, y: number, size: number) => area([x, y], [x + size, y], [x + size, y + size], [x, y + size])
const zone = (id: string, polygon: unknown, more: Partial<Zone> = {}): Zone => ({ id, polygon, feeMinor: 100n, minOrderMinor: 0n, freeOverMinor: null, etaMinMinutes: 20, etaMaxMinutes: 30, priority: 0, ...more })
const branch = (id: string, more: Partial<Reach> = {}): Reach => ({ id, isActive: true, acceptsDelivery: true, deliveryKm: 5, latitude: 33.9, longitude: 35.5, prepMinutes: 15, deliveryFeeMinor: 200n, minOrderMinor: 1000n, zones: [], ...more })
const at = (longitude: number, latitude: number) => ({ latitude, longitude })

describe('a drawn area', () => {
  it.each<[string, unknown, string | undefined]>([
    ['a box', box(0, 0, 1), undefined], ['a triangle', area([0, 0], [2, 0], [1, 1]), undefined], ['with a bay', area([0, 0], [4, 0], [4, 4], [2, 1], [0, 4]), undefined],
    ['a corner in the middle of a side', area([0, 0], [1, 0], [2, 0], [2, 2]), undefined],
    ['no polygon', { type: 'Point', coordinates: [0, 0] }, 'shape'], ['with a hole', { type: 'Polygon', coordinates: [box(0, 0, 9).coordinates[0], box(1, 1, 1).coordinates[0]] }, 'shape'], ['outside the world', box(180, 0, 1), 'shape'], ['text', { type: 'Polygon', coordinates: [[['0', 0]]] }, 'shape'],
    ['two points', area([0, 0], [1, 1]), 'points'], ['201 points', area(...Array.from({ length: 200 }, (_, i): [number, number] => [Math.cos(i / 32), Math.sin(i / 32)])), 'points'],
    ['open', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] }, 'open'],
    ['a bow tie', area([0, 0], [1, 1], [1, 0], [0, 1]), 'crosses'], ['a line back over itself', area([0, 0], [2, 0], [1, 0]), 'crosses'], ['a corner on another side', area([0, 0], [4, 0], [4, 4], [2, 0], [0, 4]), 'crosses'], ['the same corner twice', area([0, 0], [1, 0], [1, 0], [1, 1]), 'crosses'],
  ])('%s', (_, polygon, problem) => { expect(polygonProblem(polygon)).toBe(problem) })
  it('knows what is inside, also with a bay', () => {
    const bay = area([0, 0], [4, 0], [4, 4], [2, 1], [0, 4])
    expect([at(1, 1), at(2, 0.5), at(2, 2), at(5, 1), at(-1, 4)].map((p) => isInside(bay, p))).toEqual([true, true, false, false, false])
  })
})

describe('delivery', () => {
  it('a circle without areas; with them only the areas, the most important one first', () => {
    const b = branch('b'), near = at(35.51, 33.9), far = at(35.7, 33.9)
    expect(deliveryOf(b, near)).toEqual({ feeMinor: 200n, minOrderMinor: 1000n, freeOverMinor: null, etaMinMinutes: 27, etaMaxMinutes: 37 })
    expect(deliveryOf(b, far)).toBeUndefined()
    const zones = [zone('wide', box(35.6, 33.8, 0.2)), zone('small', box(35.69, 33.89, 0.02), { feeMinor: 300n, priority: 1 })], z = branch('z', { zones })
    expect([deliveryOf(z, near), deliveryOf(z, far)?.feeMinor, deliveryOf(z, at(35.65, 33.9))?.feeMinor, deliveryOf(z)?.feeMinor]).toEqual([undefined, 300n, 100n, 300n])
    expect([whoDelivers([b, z], far)?.branch.id, whoDelivers([b, z], near)?.branch.id, whoDelivers([b, z], at(0, 0)), whoDelivers([{ ...z, acceptsDelivery: false }], far)]).toEqual(['z', 'b', undefined, undefined])
  })
  it('is free from a certain sum on', () => { const d = { ...zone('a', null), freeOverMinor: 3000n }; expect([feeOf(d, 2999n), feeOf(d, 3000n), feeOf(undefined, 0n)]).toEqual([100n, 0n, 0n]) })
  it('without areas the same branch as on the screens, for 10,000 places', () => {
    const d = dice(5), all = Array.from({ length: 6 }, (_, i) => branch(`b${i}`, { latitude: 33 + d.int(0, 1000) / 1000, longitude: 35 + d.int(0, 1000) / 1000, deliveryKm: d.int(1, 40), acceptsDelivery: d.yes(0.8) })), wrong: number[] = []
    for (let n = 0; n < 10_000; n++) { const to = at(35 + d.int(0, 1000) / 1000, 33 + d.int(0, 1000) / 1000); if (whoDelivers(all, to)?.branch.id !== branchFor(all, to)?.id) wrong.push(n) }
    expect(wrong).toEqual([])
  })
})
