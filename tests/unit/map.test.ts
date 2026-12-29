import { describe, expect, it } from 'vitest'
import { distanceKm } from '../../packages/fixtures/src'
import { fromWorld, MAP, tileList, tilesFor, tileUrl, toWorld, worldLength } from '../../packages/shared/src'

const beirut = { latitude: 33.8975, longitude: 35.523 }
describe('map', () => {
  it('finds a place again after going to the world map and back', () => {
    for (const p of [beirut, { latitude: 0, longitude: 0 }, { latitude: -33.9, longitude: 151.2 }, { latitude: 60, longitude: -179.9 }]) {
      const w = toWorld(p), back = fromWorld(w.x, w.y)
      expect(back.latitude).toBeCloseTo(p.latitude, 9); expect(back.longitude).toBeCloseTo(p.longitude, 9)
    }
  })
  it('uses the same tile numbers as OpenStreetMap', () => {
    // The formula of the OpenStreetMap wiki ("Slippy map tilenames"), written the other way round.
    const z = 16, r = (beirut.latitude * Math.PI) / 180, x = Math.floor(((beirut.longitude + 180) / 360) * 2 ** z), y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)
    const w = toWorld(beirut), one = tilesFor(w.x, w.y, z, 1, 1)
    expect([one.x0, one.y0]).toEqual([x, y])
    expect(tileUrl(z, x, y)).toBe(`https://tile.openstreetmap.org/16/${x}/${y}.png`)
  })
  it('asks only for tiles that touch the window', () => {
    const w = toWorld(beirut)
    for (const zoom of [9, 13, 16, 16.4, 18.6, 19]) {
      const [width, height] = [335, 388], r = tilesFor(w.x, w.y, zoom, width, height), size = MAP.tile * 2 ** (zoom - r.z), n = MAP.tile * 2 ** zoom
      const left = w.x * n - width / 2, top = w.y * n - height / 2
      expect(r.x0 * size).toBeLessThanOrEqual(left); expect((r.x1 + 1) * size).toBeGreaterThanOrEqual(left + width - 1e-3)
      expect(r.y0 * size).toBeLessThanOrEqual(top); expect((r.y1 + 1) * size).toBeGreaterThanOrEqual(top + height - 1e-3)
      for (const t of tileList(r)) { expect((t.x + 1) * size).toBeGreaterThan(left); expect(t.x * size).toBeLessThan(left + width); expect((t.y + 1) * size).toBeGreaterThan(top); expect(t.y * size).toBeLessThan(top + height) }
    }
  })
  it('never leaves the world and wraps around the date line', () => {
    expect(tilesFor(0.5, 0, 9, 400, 400).y0).toBe(0); expect(tilesFor(0.5, 1, 9, 400, 400).y1).toBe(511)
    expect(tileUrl(2, -1, 0)).toContain('/2/3/0.png'); expect(tileUrl(2, 4, 0)).toContain('/2/0/0.png')
  })
  it('draws the delivery edge where the distance says it is', () => {
    const w = toWorld(beirut), length = worldLength(beirut, 6)
    for (const edge of [fromWorld(w.x + length, w.y), fromWorld(w.x, w.y - length)]) expect(distanceKm(beirut, edge)).toBeCloseTo(6, 1)
  })
})
