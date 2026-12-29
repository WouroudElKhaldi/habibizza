import { around, middle, rotated, spotKinds, type Floor, type Spot } from '@hbz/fixtures'
import type { T } from '@hbz/shared'

/** Pixels per centimetre. */
export const ZOOM = { min: 0.02, max: 3, /** A table is easy to see and to press. */ near: 0.6, step: 1.5 }
/** So much floor may be seen behind a wall, in pixels. */
const EDGE = 24
type Box = { w: number; h: number }

export const zoomIn = (scale: number, by: number) => { 'worklet'; return Math.max(ZOOM.min, Math.min(ZOOM.max, scale * by)) }
/** The whole floor is in sight, with a little air around it. */
export const fitScale = (room: Box, view: Box) => zoomIn(Math.min(view.w / (room.w + room.w * 0.04), view.h / (room.h + room.h * 0.04)), 1)
/** The first look: the floor fills the window, but a very long one is not blown up. */
export const firstScale = (room: Box, view: Box) => zoomIn(Math.min(Math.max(view.w / room.w, view.h / room.h), Math.max(fitScale(room, view), ZOOM.near)), 1)
/** Keeps the middle of the window over the room, on one axis. A room smaller than the window stands in the middle. */
export function hold(at: number, room: number, view: number, scale: number) {
  'worklet'
  const half = view / 2 / scale, edge = EDGE / scale
  return room + edge * 2 <= half * 2 ? room / 2 : Math.max(half - edge, Math.min(room + edge - half, at))
}

/** The name of an area stands at its lower edge, or where nothing covers it; `left` and `right` are the lower corners. `w` and `h`: the size of the words in centimetres. */
export function areaName(floor: Floor, zone: Spot, w: number, h: number): 'bottom' | 'top' | 'middle' | 'left' | 'right' {
  if (zone.turn % 180) return 'bottom'
  const center = zone.x + (zone.w - w) / 2, others = floor.spots.filter((s) => s.kind !== 'ZONE').map(around)
  const free = (y: number, x = center) => !others.some((o) => o.x < x + w && o.x + o.w > x && o.y < y + h && o.y + o.h > y), up = zone.turn % 360 === 0
  const low = zone.y + zone.h - h
  return free(up ? low : zone.y) ? 'bottom' : free(up ? zone.y : low) ? 'top' : free(zone.y + (zone.h - h) / 2) ? 'middle' : up && free(low, zone.x) ? 'left' : up && free(low, zone.x + zone.w - w) ? 'right' : 'bottom'
}

/** What lies under the finger, `x` and `y` in centimetres. Tables first; `least` is the smallest size that a finger can hit. */
export function spotAt(floor: Floor, x: number, y: number, least: number): Spot | undefined {
  const hits = floor.spots.flatMap((s, i) => {
    const quiet = spotKinds[s.kind].quiet && !s.name, table = s.kind === 'TABLE'
    if (quiet) return []
    const m = middle(s), d = rotated(x - m.x, y - m.y, -s.turn), side = table ? least : 0
    if (Math.abs(d.x) > Math.max(s.w, side) / 2 || Math.abs(d.y) > Math.max(s.h, side) / 2) return []
    return [{ s, i, order: table ? 0 : s.kind === 'ZONE' ? 2 : 1, far: Math.hypot(d.x, d.y) }]
  })
  // Two tables: the nearer one. Two places: the one that is drawn on top.
  return hits.sort((a, b) => a.order - b.order || (a.order ? b.i - a.i : a.far - b.far))[0]?.s
}

/** Pressing the same place again goes on to the next one, so every toilet can be found. */
export function nextOf<S extends { spot: { id: string } }>(nearest: S[], steady: S[], now?: string): S | undefined {
  const i = steady.findIndex((x) => x.spot.id === now)
  return i < 0 ? nearest[0] : steady[(i + 1) % steady.length]
}

export function seatsText(n: number, t: T): string {
  const last = n % 100
  return t(n === 1 ? '1 seat' : `${n} seats`, n === 1 ? 'مقعد واحد' : n === 2 ? 'مقعدان' : last >= 3 && last <= 10 ? `${n} مقاعد` : last >= 11 ? `${n} مقعدًا` : `${n} مقعد`)
}
