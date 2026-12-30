import { branchFor, distanceKm, type BranchFacts, type Place } from './branches.rules.ts'

// Where a branch delivers and for how much. Areas drawn by the staff count; a branch without them delivers in a circle (ADR-023).

/** Longitude first, as GeoJSON has it. */
type Point = readonly [number, number]
export type Zone = { id: string; polygon: unknown; feeMinor: bigint; minOrderMinor: bigint; freeOverMinor: bigint | null; etaMinMinutes: number; etaMaxMinutes: number; priority: number }
export type Reach = Pick<BranchFacts, 'id' | 'isActive' | 'acceptsDelivery' | 'deliveryKm' | 'latitude' | 'longitude'> & { prepMinutes: number; deliveryFeeMinor: bigint; minOrderMinor: bigint; /** Only those in use. */ zones: readonly Zone[] }
export type Delivery = Pick<Zone, 'feeMinor' | 'minOrderMinor' | 'freeOverMinor' | 'etaMinMinutes' | 'etaMaxMinutes'>

const isPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(Number(p[0])) <= 180 && Math.abs(Number(p[1])) <= 90
/** The corners, or nothing when this is no polygon of one line. */
function cornersOf(polygon: unknown): Point[] | undefined {
  const p = polygon as { type?: unknown; coordinates?: unknown } | null
  if (p?.type !== 'Polygon' || !Array.isArray(p.coordinates) || p.coordinates.length !== 1) return undefined
  const line: unknown = p.coordinates[0]
  return Array.isArray(line) && line.every(isPoint) ? line : undefined
}
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
/** On which side of the line a-b lies c: above, below, or 0 on it. */
const side = (a: Point, b: Point, c: Point) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const between = (a: Point, b: Point, c: Point) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1])
function touch(a: Point, b: Point, c: Point, d: Point) {
  const [p, q, r, s] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)]
  return (p !== q && r !== s) || (p === 0 && between(a, b, c)) || (q === 0 && between(a, b, d)) || (r === 0 && between(c, d, a)) || (s === 0 && between(c, d, b))
}
/** What is wrong with a drawn area, or nothing. */
export function polygonProblem(polygon: unknown): 'shape' | 'points' | 'open' | 'crosses' | undefined {
  const all = cornersOf(polygon), first = all?.[0], last = all?.at(-1)
  if (!all) return 'shape'
  if (all.length < 4 || all.length > 200 || !first || !last) return 'points'
  if (!same(first, last)) return 'open'
  const edges = all.slice(1).map((to, i) => [all[i] ?? to, to] as const)
  for (const [i, [a, b]] of edges.entries()) {
    if (same(a, b)) return 'crosses'
    for (const [j, [c, d]] of edges.entries()) {
      if (j <= i) continue
      // Neighbours share a corner. They may not run back over each other.
      const isNext = j === i + 1, isLast = i === 0 && j === edges.length - 1
      if (isNext || isLast) { const [far, near, end] = isNext ? [a, b, d] : [b, a, c]; if (side(far, near, end) === 0 && (between(far, near, end) || between(near, end, far))) return 'crosses' } else if (touch(a, b, c, d)) return 'crosses'
    }
  }
}
/** Counts how often a line to the east leaves the area. */
export function isInside(polygon: unknown, { latitude: y, longitude: x }: Place) {
  const all = cornersOf(polygon) ?? []
  return all.slice(1).filter((b, i) => { const a = all[i] ?? b; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] }).length % 2 === 1
}

/** Minutes on the road that the screens add to the kitchen's time, and how much later it may get. */
const ROAD = 12, LATER = 10
/** What a delivery to this place costs, or nothing when the branch does not go there. Without a place: what it costs at most, so that nobody is surprised at the end. */
export function deliveryOf(b: Reach, to?: Place): Delivery | undefined {
  if (!b.zones.length) return to && distanceKm(b, to) > b.deliveryKm ? undefined : { feeMinor: b.deliveryFeeMinor, minOrderMinor: b.minOrderMinor, freeOverMinor: null, etaMinMinutes: b.prepMinutes + ROAD, etaMaxMinutes: b.prepMinutes + ROAD + LATER }
  if (!to) return b.zones.reduce((most, z) => (z.feeMinor > most.feeMinor ? z : most))
  return b.zones.filter((z) => isInside(z.polygon, to)).toSorted((x, y) => y.priority - x.priority || (x.id < y.id ? -1 : 1))[0]
}
export const feeOf = (d: Delivery | undefined, subtotalMinor: bigint) => (!d || (d.freeOverMinor !== null && subtotalMinor >= d.freeOverMinor) ? 0n : d.feeMinor)
/** The nearest branch that goes there. */
export function whoDelivers<T extends Reach>(branches: readonly T[], to: Place) {
  const branch = branchFor(branches, to, (b) => deliveryOf(b, to) !== undefined), delivery = branch && deliveryOf(branch, to)
  return branch && delivery && { branch, delivery }
}
