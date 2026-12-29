import type { ColorToken } from '@hbz/tokens'
import type { Text } from '@hbz/shared'
import { uid } from './menu'
import type { Table, World } from './types'

/** All sizes are centimetres in the real room. The room is never mirrored: a plan looks the same in Arabic. */
export type SpotKind = 'TABLE' | 'ZONE' | 'KITCHEN' | 'OVEN' | 'BAR' | 'COUNTER' | 'TILL' | 'WAITERS' | 'PICKUP' | 'TOILET' | 'SINK' | 'KIDS' | 'PRAYER' | 'STAGE' | 'STORAGE' | 'COLD' | 'OFFICE' | 'STAFF' | 'ENTRANCE' | 'EXIT' | 'DOOR' | 'STAIRS' | 'LIFT' | 'WALL' | 'WINDOW' | 'PILLAR' | 'SOFA' | 'PLANT' | 'PARKING' | 'CUSTOM' | 'CLOSED'
export type Tone = 'plain' | 'sand' | 'green' | 'dark' | 'gold' | 'red' | 'blue' | 'wall'
export type Spot = {
  id: string; kind: SpotKind; x: number; y: number; w: number; h: number; /** Degrees, clockwise. */ turn: number; round?: boolean
  /** Only for a table: number, seats and QR code live in World.tables. */ tableId?: string
  /** Own words instead of the name of the kind. */ name?: Text; tone?: Tone; /** Guests see a closed room without a name. */ staffOnly?: boolean
}
export type Floor = { id: string; name: Text; w: number; h: number; spots: Spot[] }
export type Plan = { /** Goes up with every change, so two people never overwrite each other unseen. */ version: number; floors: Floor[] }
export type PlanTable = Pick<Table, 'id' | 'number' | 'seats'>

type Kind = { name: Text; /** One path on a 24 grid. */ icon: string; w: number; h: number; tone: Tone; group: 'service' | 'guests' | 'staff' | 'building'; round?: true; staffOnly?: true; /** Guests may look for it. */ find?: true; /** Drawn without words. */ quiet?: true }
export const spotKinds: Record<SpotKind, Kind> = {
  TABLE: { name: ['Table', 'طاولة'], icon: 'M3 9h18M5 9l-1 11M19 9l1 11', w: 110, h: 110, tone: 'plain', group: 'guests' },
  ZONE: { name: ['Area', 'منطقة'], icon: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4', w: 600, h: 400, tone: 'sand', group: 'guests' },
  KITCHEN: { name: ['Kitchen', 'المطبخ'], icon: 'M7 14a4 4 0 1 1 1-7.900 4.500 4.500 0 0 1 8 0A4 4 0 1 1 17 14v6H7ZM7 17h10', w: 400, h: 300, tone: 'dark', group: 'service' },
  OVEN: { name: ['Pizza oven', 'فرن البيتزا'], icon: 'M4 20v-8a8 8 0 0 1 16 0v8ZM8.500 20v-5a3.500 3.500 0 0 1 7 0v5', w: 160, h: 160, tone: 'red', group: 'service' },
  BAR: { name: ['Bar', 'البار'], icon: 'M5 4h14l-7 8ZM12 12v8M8 20h8', w: 400, h: 100, tone: 'dark', group: 'service', find: true },
  COUNTER: { name: ['Counter', 'الكاونتر'], icon: 'M3 9h18v3H3ZM5 12v8h14v-8', w: 300, h: 80, tone: 'dark', group: 'service' },
  TILL: { name: ['Till', 'الصندوق'], icon: 'M4 11h16v9H4ZM7 11V4h7v7M8 15h.010M12 15h.010M16 15h.010', w: 140, h: 80, tone: 'gold', group: 'service', find: true },
  WAITERS: { name: ['Waiters', 'النُدُل'], icon: 'M6 17v-6a6 6 0 0 1 12 0v6l1.500 1.500h-15ZM10.500 21h3', w: 140, h: 80, tone: 'gold', group: 'service' },
  PICKUP: { name: ['Pick-up point', 'نقطة الاستلام'], icon: 'M6 8h12l1 12H5ZM9 8V6a3 3 0 0 1 6 0v2', w: 160, h: 80, tone: 'gold', group: 'service', find: true },
  TOILET: { name: ['Toilets', 'الحمامات'], icon: 'M7 3.500a1.500 1.500 0 1 0 .010 0ZM17 3.500a1.500 1.500 0 1 0 .010 0ZM4.500 9h5v6h-1v6h-3v-6h-1ZM17 9l-3 7h1.500v5h3v-5H20Z', w: 220, h: 200, tone: 'blue', group: 'guests', find: true },
  SINK: { name: ['Hand wash', 'مغاسل'], icon: 'M12 3.500c3 4 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 3-6.500 6-10.500Z', w: 120, h: 60, tone: 'blue', group: 'guests', find: true },
  KIDS: { name: ['Kids’ corner', 'ركن الأطفال'], icon: 'M12 4a8 8 0 1 0 .010 0ZM9 10h.010M15 10h.010M8.500 14c2 2.500 5 2.500 7 0', w: 300, h: 250, tone: 'green', group: 'guests', find: true },
  PRAYER: { name: ['Prayer room', 'مصلّى'], icon: 'M5 20V12c0-4 4-5 7-8 3 3 7 4 7 8v8ZM10 20v-4a2 2 0 0 1 4 0v4', w: 250, h: 250, tone: 'green', group: 'guests', find: true },
  STAGE: { name: ['Music', 'الموسيقى'], icon: 'M9 18V6l10-2v12M6.500 15.500a2.500 2.500 0 1 0 .010 0ZM16.500 13.500a2.500 2.500 0 1 0 .010 0Z', w: 300, h: 200, tone: 'gold', group: 'guests' },
  STORAGE: { name: ['Storage', 'المخزن'], icon: 'M4 8l8-4 8 4v9l-8 4-8-4ZM4 8l8 4 8-4M12 12v9', w: 220, h: 200, tone: 'plain', group: 'staff', staffOnly: true },
  COLD: { name: ['Cold room', 'غرفة التبريد'], icon: 'M12 3v18M4 7.500l16 9M20 7.500l-16 9', w: 200, h: 200, tone: 'blue', group: 'staff', staffOnly: true },
  OFFICE: { name: ['Office', 'المكتب'], icon: 'M4 7h16v12H4ZM9 7V4h6v3M4 12h16', w: 250, h: 220, tone: 'plain', group: 'staff', staffOnly: true },
  STAFF: { name: ['Staff room', 'غرفة الموظفين'], icon: 'M12 4a4 4 0 1 0 .010 0ZM4.500 20c1-4 4-6 7.500-6s6.500 2 7.500 6', w: 250, h: 220, tone: 'plain', group: 'staff', staffOnly: true },
  ENTRANCE: { name: ['Entrance', 'المدخل'], icon: 'M10 4h9v16h-9M3 12h11M10 8l4 4-4 4', w: 200, h: 60, tone: 'gold', group: 'building', find: true },
  EXIT: { name: ['Emergency exit', 'مخرج الطوارئ'], icon: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4', w: 160, h: 60, tone: 'green', group: 'building', find: true },
  DOOR: { name: ['Door', 'باب'], icon: 'M6 20V4h12v16M4 20h16M14.500 12h.010', w: 100, h: 20, tone: 'gold', group: 'building', quiet: true },
  STAIRS: { name: ['Stairs', 'الدرج'], icon: 'M3 20h5v-5h5v-5h5V5h3', w: 200, h: 200, tone: 'plain', group: 'building', find: true },
  LIFT: { name: ['Lift', 'المصعد'], icon: 'M5 3h14v18H5ZM9 10l3-3 3 3M9 14l3 3 3-3', w: 160, h: 160, tone: 'plain', group: 'building', find: true },
  WALL: { name: ['Wall', 'جدار'], icon: 'M3 6h18v12H3ZM3 12h18M9 6v6M15 12v6', w: 300, h: 15, tone: 'wall', group: 'building', quiet: true },
  WINDOW: { name: ['Window', 'نافذة'], icon: 'M4 4h16v16H4ZM12 4v16M4 12h16', w: 200, h: 15, tone: 'blue', group: 'building', quiet: true },
  PILLAR: { name: ['Pillar', 'عمود'], icon: 'M6 4h12M6 20h12M8 4v16M16 4v16M12 4v16', w: 50, h: 50, tone: 'wall', group: 'building', round: true, quiet: true },
  SOFA: { name: ['Sofa', 'كنبة'], icon: 'M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 12a2 2 0 0 1 4 0v3h10v-3a2 2 0 0 1 4 0v6H3Z', w: 220, h: 80, tone: 'green', group: 'guests', quiet: true },
  PLANT: { name: ['Plant', 'نبتة'], icon: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15ZM5 19l8-8', w: 60, h: 60, tone: 'green', group: 'building', round: true, quiet: true },
  PARKING: { name: ['Parking', 'موقف السيارات'], icon: 'M8 20V4h5a4.500 4.500 0 0 1 0 9H8', w: 500, h: 250, tone: 'plain', group: 'building', find: true },
  CUSTOM: { name: ['Something else', 'شيء آخر'], icon: 'M4 20l1-4L16 5l3 3L8 19ZM13.500 7.500l3 3', w: 200, h: 150, tone: 'plain', group: 'building', find: true },
  CLOSED: { name: ['Staff only', 'للموظفين فقط'], icon: 'M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3', w: 200, h: 200, tone: 'plain', group: 'staff' },
}
/** Background and text of a tone. Every pair is readable in light and dark. */
export const tones: Record<Tone, readonly [back: ColorToken, front: ColorToken]> = { plain: ['surfaceRaised', 'text'], sand: ['peach', 'text'], green: ['sage', 'onGold'], dark: ['brand', 'onBrand'], gold: ['gold', 'onGold'], red: ['tomato', 'onTomato'], blue: ['infoSoft', 'text'], wall: ['textMuted', 'bg'] }
export const toneOf = (s: Spot): Tone => s.tone ?? spotKinds[s.kind].tone
export const nameOf = (s: Spot): Text => { const n = spotKinds[s.kind].name, own = s.name; return own ? [own[0].trim() || own[1].trim() || n[0], own[1].trim() || own[0].trim() || n[1]] : n }

// ---- geometry -------------------------------------------------------------------
export const MIN_SIDE = 10
export const snapTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : Math.round(v))
const rad = (deg: number) => (deg * Math.PI) / 180
export const rotated = (x: number, y: number, deg: number) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return { x: x * c - y * s, y: x * s + y * c } }
export const middle = (s: Pick2<Spot>) => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 })
type Pick2<S extends Spot> = Pick<S, 'x' | 'y' | 'w' | 'h'>
/** The upright box around a turned object. */
export function around(s: Pick2<Spot> & { turn: number }) {
  const m = middle(s), c = Math.abs(Math.cos(rad(s.turn))), n = Math.abs(Math.sin(rad(s.turn))), w = s.w * c + s.h * n, h = s.w * n + s.h * c
  return { x: m.x - w / 2, y: m.y - h / 2, w, h }
}
const inside = (from: number, size: number, room: number) => (size >= room ? (room - size) / 2 : Math.max(0, Math.min(room - size, from)))
/** Moves an object back into the room when it stands over the edge. */
export function keepIn<S extends Spot>(f: Pick<Floor, 'w' | 'h'>, s: S): S {
  const b = around(s), dx = inside(b.x, b.w, f.w) - b.x, dy = inside(b.y, b.h, f.h) - b.y
  return Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? s : { ...s, x: s.x + dx, y: s.y + dy }
}
/** Moves several objects together; the group stops at the wall as one. */
export function moved(f: Pick<Floor, 'w' | 'h'>, list: Spot[], dx: number, dy: number): Spot[] {
  if (!list.length) return []
  const b = list.map(around), x0 = Math.min(...b.map((q) => q.x)), y0 = Math.min(...b.map((q) => q.y)), w = Math.max(...b.map((q) => q.x + q.w)) - x0, h = Math.max(...b.map((q) => q.y + q.h)) - y0
  const mx = inside(x0 + dx, w, f.w) - x0, my = inside(y0 + dy, h, f.h) - y0
  return list.map((s) => ({ ...s, x: s.x + mx, y: s.y + my }))
}
/** Drags one side or corner by (dx, dy) on the floor; the opposite side stays where it is, also when the object is turned. */
export function resized(s: Spot, sx: -1 | 0 | 1, sy: -1 | 0 | 1, dx: number, dy: number, step: number): Spot {
  const d = rotated(dx, dy, -s.turn), w = sx ? Math.max(MIN_SIDE, snapTo(s.w + sx * d.x, step)) : s.w, h = sy ? Math.max(MIN_SIDE, snapTo(s.h + sy * d.y, step)) : s.h
  const m = middle(s), by = rotated((sx * (w - s.w)) / 2, (sy * (h - s.h)) / 2, s.turn)
  return { ...s, w, h, x: m.x + by.x - w / 2, y: m.y + by.y - h / 2 }
}
export const CHAIR = 42
/** Where the chairs stand, measured from the middle of the table. */
export function chairs(s: Pick2<Spot> & { round?: boolean }, seats: number): { x: number; y: number }[] {
  const out = CHAIR / 6 // most of a chair looks out from under the table
  if (s.round) return Array.from({ length: seats }, (_, i) => { const a = (i / seats) * 2 * Math.PI + (seats === 2 ? 0 : -Math.PI / 2); return { x: Math.cos(a) * (s.w / 2 + out), y: Math.sin(a) * (s.h / 2 + out) } })
  const long = s.w >= s.h, side = long ? s.w : s.h, end = long ? s.h : s.w, fits = (len: number) => Math.max(1, Math.floor(len / 55))
  // Long sides first, then the ends; what is left squeezes in on the long sides.
  const n = [0, 0, 0, 0], room = [fits(side), fits(side), fits(end), fits(end)]
  for (let i = 0; i < seats; i++) { const free = [0, 1, 2, 3].filter((k) => (n[k] ?? 0) < (room[k] ?? 0)), pair = free.filter((k) => k < 2).length ? free.filter((k) => k < 2) : free, k = (pair.length ? pair : [0, 1]).reduce((a, b) => ((n[b] ?? 0) < (n[a] ?? 0) ? b : a)); n[k] = (n[k] ?? 0) + 1 }
  return n.flatMap((count, k) => Array.from({ length: count }, (_, i) => {
    const len = k < 2 ? side : end, across = (k < 2 ? end : side) / 2 + out, along = ((i + 0.5) / count - 0.5) * len, sign = k % 2 ? 1 : -1
    return (k < 2) === long ? { x: along, y: sign * across } : { x: sign * across, y: along }
  }))
}
/** What fits into a box of this many pixels, for words of 13 px. */
export function labelFit(name: string, w: number, h: number, k = 1): 'both' | 'name' | 'icon' | 'none' {
  const letter = 7.6 * k, line = 18 * k, longest = Math.max(...name.split(' ').map((x) => x.length)) * letter, lines = Math.ceil((name.length * letter) / Math.max(1, w - 8))
  if (longest <= w - 8 && lines * line <= h) return lines * line + 24 <= h ? 'both' : 'name'
  return Math.min(w, h) >= 20 ? 'icon' : 'none'
}

// ---- reading ----------------------------------------------------------------------
export function spotOfTable(plan: Plan, tableId: string): { floor: Floor; spot: Spot } | undefined {
  for (const floor of plan.floors) { const spot = floor.spots.find((s) => s.tableId === tableId); if (spot) return { floor, spot } }
}
/** Where a table stands, in words: the smallest named area around it, otherwise its floor. */
export function whereIs(w: Pick<World, 'plan'>, tableId: string): Text | undefined {
  const at = spotOfTable(w.plan, tableId)
  if (!at) return undefined
  const m = middle(at.spot)
  const zone = at.floor.spots.filter((s) => s.kind === 'ZONE').filter((s) => { const c = middle(s), d = rotated(m.x - c.x, m.y - c.y, -s.turn); return Math.abs(d.x) <= s.w / 2 && Math.abs(d.y) <= s.h / 2 }).sort((a, b) => a.w * a.h - b.w * b.h)[0]
  return zone ? nameOf(zone) : at.floor.name
}
/** Tables in the order of the plan, in groups by place. Tables without a place come last. */
export function tablesByPlace(w: Pick<World, 'plan' | 'tables'>): { place: Text | undefined; tables: Table[] }[] {
  const groups = new Map<string, { place: Text | undefined; tables: Table[] }>()
  const order = (t: Table) => { const at = spotOfTable(w.plan, t.id); return at ? w.plan.floors.indexOf(at.floor) : w.plan.floors.length }
  for (const t of [...w.tables].sort((a, b) => order(a) - order(b))) { const place = whereIs(w, t.id), key = `${order(t)} ${place?.[0] ?? ''}`; groups.set(key, { place, tables: [...(groups.get(key)?.tables ?? []), t] }) }
  return [...groups.values()]
}
/** The plan as guests may see it: rooms for staff keep their shape and lose their name. */
export const guestFloors = (plan: Plan): Floor[] => plan.floors.map((f) => ({ ...f, spots: f.spots.map(({ name, tone, ...s }) => (s.staffOnly && s.kind !== 'TABLE' ? { ...s, kind: 'CLOSED' as const } : { ...s, ...(name ? { name } : {}), ...(tone ? { tone } : {}) })) }))
/** Places guests look for, one entry per name, nearest floor first. */
export function placesToFind(floors: Floor[], from = 0): { name: Text; spots: { floor: number; spot: Spot }[] }[] {
  const found = new Map<string, { name: Text; spots: { floor: number; spot: Spot }[] }>()
  floors.forEach((f, floor) => f.spots.forEach((spot) => { if (!spotKinds[spot.kind].find) return; const name = nameOf(spot), e = found.get(name[0]) ?? { name, spots: [] }; e.spots.push({ floor, spot }); found.set(name[0], e) }))
  const rank = (k: SpotKind) => { const i = (['TOILET', 'SINK', 'ENTRANCE', 'BAR', 'TILL'] as SpotKind[]).indexOf(k); return i < 0 ? 9 : i }
  return [...found.values()].map((e) => ({ ...e, spots: e.spots.sort((a, b) => Math.abs(a.floor - from) - Math.abs(b.floor - from)) })).sort((a, b) => rank(a.spots[0]?.spot.kind ?? 'CUSTOM') - rank(b.spots[0]?.spot.kind ?? 'CUSTOM'))
}

/** Why a plan cannot be saved, or nothing. There is no upper limit for floors, objects, sizes or seats. */
export function planProblem(floors: Floor[], tables: PlanTable[]): 'NO_FLOOR' | 'SIZE' | 'NUMBER' | 'SEATS' | 'PLACE' | undefined {
  const real = (...n: number[]) => n.every(Number.isFinite), all = floors.flatMap((f) => f.spots), ids = [...floors.map((f) => f.id), ...all.map((s) => s.id)], placed = all.filter((s) => s.kind === 'TABLE').map((s) => s.tableId)
  if (!floors.length) return 'NO_FLOOR'
  if (floors.some((f) => !real(f.w, f.h) || f.w < 100 || f.h < 100) || all.some((s) => !real(s.x, s.y, s.w, s.h, s.turn) || s.w < MIN_SIDE || s.h < MIN_SIDE)) return 'SIZE'
  if (tables.some((t) => !t.number.trim()) || new Set(tables.map((t) => t.number.trim())).size < tables.length) return 'NUMBER'
  if (tables.some((t) => !Number.isInteger(t.seats) || t.seats < 1)) return 'SEATS'
  if (new Set(ids).size < ids.length || new Set(placed).size < placed.length || placed.some((id) => !tables.some((t) => t.id === id)) || new Set(tables.map((t) => t.id)).size < tables.length) return 'PLACE'
}

// ---- the example restaurant ------------------------------------------------------
const put = (key: string, kind: SpotKind, x: number, y: number, w = spotKinds[kind].w, h = spotKinds[kind].h, more: Partial<Spot> = {}): Spot => ({ id: uid('spot:' + key), kind, x, y, w, h, turn: 0, ...(spotKinds[kind].round ? { round: true } : {}), ...(spotKinds[kind].staffOnly ? { staffOnly: true } : {}), ...more })
const table = (n: number, x: number, y: number, w: number, h: number, more: Partial<Spot> = {}) => put('table' + n, 'TABLE', x, y, w, h, { tableId: uid('table:' + n), ...more })
export const examplePlan = (): Plan => ({ version: 1, floors: [
  { id: uid('floor:ground'), name: ['Ground floor', 'الطابق الأرضي'], w: 1600, h: 1000, spots: [
    put('kitchen', 'KITCHEN', 0, 0, 480, 290), put('oven', 'OVEN', 500, 20), put('bar', 'BAR', 740, 0, 420, 100), put('till', 'TILL', 1200, 0), put('waiters', 'WAITERS', 740, 170), put('storage', 'STORAGE', 1380, 0, 220, 200), put('toilet', 'TOILET', 1380, 210, 220, 200), put('stairs', 'STAIRS', 1400, 430),
    put('entrance', 'ENTRANCE', 640, 940), put('window1', 'WINDOW', 80, 985, 420), put('window2', 'WINDOW', 980, 985, 420), put('plant1', 'PLANT', 550, 930), put('plant2', 'PLANT', 870, 930), put('plant3', 'PLANT', 1530, 930),
    table(1, 80, 415, 80, 80, { round: true }), table(2, 290, 400, 110, 110), table(3, 560, 400, 110, 110), table(4, 840, 415, 80, 80, { round: true }), table(5, 1080, 410, 190, 95), table(6, 90, 700, 110, 110), table(7, 380, 690, 130, 130, { round: true }), table(8, 1010, 700, 260, 110),
  ] },
  { id: uid('floor:first'), name: ['First floor', 'الطابق الأول'], w: 1400, h: 900, spots: [
    put('terrace', 'ZONE', 520, 0, 880, 900, { name: ['Terrace', 'التراس'], tone: 'green' }), put('glass', 'WINDOW', 505, 0, 15, 560), put('stairs1', 'STAIRS', 0, 0), put('toilet1', 'TOILET', 0, 230), put('storage1', 'STORAGE', 260, 0, 220, 200), put('bar1', 'BAR', 1000, 0, 320, 90, { name: ['Juice bar', 'بار العصائر'] }), put('kids', 'KIDS', 0, 620, 320, 280),
    table(9, 640, 240, 110, 110), table(10, 960, 240, 110, 110), table(11, 660, 620, 80, 80, { round: true }), table(12, 960, 610, 190, 95), put('plant4', 'PLANT', 1320, 820), put('plant5', 'PLANT', 540, 820),
  ] },
] })

/** What a new branch starts with: one floor to arrange. `n` tables in rows, and a terrace when wanted. */
export function starterPlan(key: string, n = 6, terrace = false): Plan {
  const id = (s: Spot): Spot => ({ ...s, id: uid(`${key}:${s.id}`), ...(s.tableId ? { tableId: tableIdOf(key, s.tableId) } : {}) }), across = 4, w = 1200
  const tables = Array.from({ length: n }, (_, i) => table(i + 1, 110 + (i % across) * 280, (terrace ? 420 : 400) + Math.floor(i / across) * 230, 110, 110, i % 3 === 1 ? { round: true } : {}))
  return { version: 1, floors: [{ id: uid(`${key}:floor`), name: ['Ground floor', 'الطابق الأرضي'], w, h: 900, spots: [
    ...(terrace ? [put('terrace', 'ZONE', 0, 330, w, 570, { name: ['Terrace by the sea', 'تراس على البحر'], tone: 'green' as const })] : []),
    put('kitchen', 'KITCHEN', 0, 0, 420, 240), put('oven', 'OVEN', 440, 20), put('till', 'TILL', 780, 0), put('toilet', 'TOILET', 980, 0), put('entrance', 'ENTRANCE', 500, 840), ...tables,
  ].map(id) }] }
}
/** The example tables are called table:1, table:2, … in the main branch; every other branch has its own. */
export const tableIdOf = (key: string, id: string) => uid(`${key}:${id}`)

/** A table needs the floor under its chairs as well. */
const room = (s: Spot) => { const b = around(s), pad = s.kind === 'TABLE' ? CHAIR : 0; return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 } }
/** The nearest place around where `s` stands that nothing else covers. On a full floor it stays where it is. */
export function freePlace(floor: Floor, s: Spot): Spot {
  const others = floor.spots.filter((q) => q.id !== s.id && q.kind !== 'ZONE').map(room), first = keepIn(floor, s), step = 50
  const clear = (p: Spot) => { const a = room(p); return others.every((b) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h) }
  if (clear(first)) return first
  for (let ring = 1; ring * step <= Math.max(floor.w, floor.h); ring++) for (let i = -ring; i <= ring; i++) for (const [dx, dy] of [[i, -ring], [i, ring], [-ring, i], [ring, i]] as const) {
    const p = keepIn(floor, { ...s, x: first.x + dx * step, y: first.y + dy * step })
    if (clear(p)) return p
  }
  return first
}
