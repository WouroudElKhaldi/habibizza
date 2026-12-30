import type { Schemas } from '@hbz/contracts'
import { fromWorld, toWorld, worldLength, type LatLng as Point } from '@hbz/shared'
import { toMinor } from '../lib/format'

/** A delivery area while somebody works on it. The money and minutes are what was typed. */
export type Area = { key: string; /** Only when the server knows it. */ id?: string; name: string; /** Without the first one again at the end. */ corners: Point[]; fee: string; least: string; freeFrom: string; from: string; to: string }
type Zones = Schemas['ZoneList']['items']

const typed = (minor = 0) => (minor / 100).toFixed(2)
export const tidy = (p: Point): Point => ({ latitude: Math.round(p.latitude * 1e5) / 1e5, longitude: Math.round(p.longitude * 1e5) / 1e5 })

export function fromZones(zones: Zones): Area[] {
  return zones.map((z, i) => {
    const line = (z.polygon as { coordinates?: [number, number][][] }).coordinates?.[0] ?? []
    return { key: z.id ?? String(i), ...(z.id ? { id: z.id } : {}), name: z.name, corners: line.slice(0, -1).map(([longitude, latitude]) => ({ latitude, longitude })), fee: typed(z.feeMinor), least: typed(z.minOrderMinor), freeFrom: z.freeOverMinor === undefined ? '' : typed(z.freeOverMinor), from: String(z.etaMinMinutes), to: String(z.etaMaxMinutes) }
  })
}
/** Which fields cannot be saved like this. */
export function wrongIn(a: Area): Set<'name' | 'fee' | 'least' | 'freeFrom' | 'from' | 'to'> {
  const from = toMinor(a.from, 0) ?? 0, to = toMinor(a.to, 0) ?? 0
  return new Set([
    ...(a.name.trim() ? [] : ['name' as const]), ...(toMinor(a.fee) === null ? ['fee' as const] : []), ...(a.least.trim() && toMinor(a.least) === null ? ['least' as const] : []), ...(a.freeFrom.trim() && toMinor(a.freeFrom) === null ? ['freeFrom' as const] : []),
    ...(from < 1 || from > 600 ? ['from' as const] : []), ...(to < Math.max(1, from) || to > 600 ? ['to' as const] : []),
  ])
}
/** The order of the list decides where two areas overlap: the first one counts. */
export function toZones(areas: Area[]): Zones {
  return areas.map((a, i) => ({
    ...(a.id ? { id: a.id } : {}), name: a.name.trim(), feeMinor: toMinor(a.fee) ?? 0, minOrderMinor: toMinor(a.least) ?? 0, ...(a.freeFrom.trim() ? { freeOverMinor: toMinor(a.freeFrom) ?? 0 } : {}), etaMinMinutes: toMinor(a.from, 0) ?? 0, etaMaxMinutes: toMinor(a.to, 0) ?? 0, priority: areas.length - i,
    polygon: { type: 'Polygon', coordinates: [[...a.corners, ...a.corners.slice(0, 1)].map((p) => [p.longitude, p.latitude])] },
  }))
}

/** Something to begin with: eight corners around a place. */
export function ringAround(at: Point, km: number): Point[] {
  const c = toWorld(at), r = worldLength(at, km)
  return Array.from({ length: 8 }, (_, i) => { const turn = ((i + 0.5) * Math.PI) / 4; return tidy(fromWorld(c.x + r * Math.cos(turn), c.y + r * Math.sin(turn))) })
}
/** The middle of the side that begins at this corner. */
export function middleAfter(corners: Point[], i: number): Point {
  const a = toWorld(corners[i] as Point), b = toWorld(corners[(i + 1) % corners.length] as Point)
  return tidy(fromWorld((a.x + b.x) / 2, (a.y + b.y) / 2))
}
/** Does the line around it cross itself? The server refuses that. Here it shows while a corner is pulled. */
export function crosses(corners: Point[]): boolean {
  const side = (a: Point, b: Point, c: Point) => Math.sign((b.longitude - a.longitude) * (c.latitude - a.latitude) - (b.latitude - a.latitude) * (c.longitude - a.longitude))
  const lines = corners.map((a, i) => [a, corners[(i + 1) % corners.length] ?? a] as const)
  // Neighbours share a corner, and so do the last side and the first.
  return lines.some(([a, b], i) => lines.some(([c, d], k) => k > i + 1 && !(i === 0 && k === lines.length - 1) && side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)))
}
/** Where to look, and how close, to see all of these places in a window of w by h. */
export function viewOf(places: Point[], w: number, h: number, tile: number, min: number, max: number) {
  const all = places.map(toWorld), xs = all.map((p) => p.x), ys = all.map((p) => p.y), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const fits = Math.log2(Math.min(w / Math.max(x1 - x0, 1e-9), h / Math.max(y1 - y0, 1e-9)) / tile)
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, zoom: Math.max(min, Math.min(max, Math.floor(fits))) }
}
