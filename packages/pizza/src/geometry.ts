export type Rng = () => number

/** Small seeded generator (mulberry32): the same pizza always looks the same, on every screen. */
export function rng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const n = (v: number) => Math.round(v * 100) / 100
type Pt = readonly [number, number]

/** Closed smooth curve through points (Catmull-Rom as cubics). */
export function smooth(p: Pt[]) {
  const at = (i: number) => p[(i + p.length) % p.length] as Pt
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`
  for (let i = 0; i < p.length; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`
  }
  return d + 'Z'
}
export function blob(r: Rng, x: number, y: number, radius: number, wobble = 0.12, count = 9, sx = 1, sy = 1) {
  const start = r() * 6.28
  return smooth(Array.from({ length: count }, (_, i) => {
    const a = start + (i / count) * Math.PI * 2
    const q = radius * (1 - wobble + r() * wobble * 2)
    return [x + Math.cos(a) * q * sx, y + Math.sin(a) * q * sy] as const
  }))
}
export function circle(x: number, y: number, q: number) {
  return `M${n(x - q)} ${n(y)}A${n(q)} ${n(q)} 0 1 0 ${n(x + q)} ${n(y)}A${n(q)} ${n(q)} 0 1 0 ${n(x - q)} ${n(y)}Z`
}
export function arc(x: number, y: number, q: number, from: number, to: number) {
  const p = (a: number) => `${n(x + Math.cos(a) * q)} ${n(y + Math.sin(a) * q)}`
  return `M${p(from)}A${n(q)} ${n(q)} 0 ${to - from > Math.PI ? 1 : 0} 1 ${p(to)}`
}
export function roundRect(x: number, y: number, w: number, h: number, q: number) {
  return `M${n(x + q)} ${n(y)}H${n(x + w - q)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + q)}V${n(y + h - q)}Q${n(x + w)} ${n(y + h)} ${n(x + w - q)} ${n(y + h)}H${n(x + q)}Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - q)}V${n(y + q)}Q${n(x)} ${n(y)} ${n(x + q)} ${n(y)}Z`
}

export type Side = 'WHOLE' | 'LEFT' | 'RIGHT'
export type Spot = { x: number; y: number; a: number }

/** Even spread by golden angle, with a little human sloppiness. Halves keep a gap at the middle line. */
export function spots(count: number, r: Rng, rMax: number, side: Side = 'WHOLE'): Spot[] {
  const total = side === 'WHOLE' ? count : count * 2 + 4
  const phase = r() * 6.28
  const all = Array.from({ length: total }, (_, i) => {
    const q = rMax * Math.sqrt((i + 0.6) / total)
    const a = phase + i * 2.39996 + (r() - 0.5) * 0.35
    return { x: Math.cos(a) * q + (r() - 0.5) * 5, y: Math.sin(a) * q + (r() - 0.5) * 5, a: r() * 360 }
  })
  if (side === 'WHOLE') return all
  return all.filter((p) => (side === 'LEFT' ? p.x < -7 : p.x > 7)).slice(0, count)
}
