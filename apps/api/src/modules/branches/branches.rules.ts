// Is a branch open, when does it open next, and which one brings the pizza (ADR-023, ADR-027).

/** `closesMin` may pass 1440: then it closes after midnight, and the time belongs to the day on which it opened. */
export type Hours = { dayOfWeek: number; opensMin: number; closesMin: number }
/** A holiday, or other hours on one day. `date` is the local day, 2027-01-31. */
export type SpecialDay = { date: string; isClosed: boolean; opensMin: number | null; closesMin: number | null }
export type Place = { latitude: number; longitude: number }
export type BranchFacts = Place & {
  id: string
  isActive: boolean
  isPaused: boolean
  acceptsDelivery: boolean
  deliveryKm: number
  /** IANA name, for example Asia/Beirut. */
  timezone: string
  hours: readonly Hours[]
  specialDays: readonly SpecialDay[]
}

const MINUTE = 60_000, DAY = 1440 * MINUTE
/** A holiday longer than this shows no next opening. */
const DAYS_AHEAD = 31

const clocks = new Map<string, Intl.DateTimeFormat>()
/** What the clock on the wall shows, written as if it were UTC, so that it can be counted with. */
function wall(at: number, timezone: string): number {
  let clock = clocks.get(timezone)
  if (!clock) clocks.set(timezone, clock = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }))
  const p = Object.fromEntries(clock.formatToParts(at).map((x) => [x.type, Number(x.value)]))
  return Date.UTC(p['year'] ?? 0, (p['month'] ?? 1) - 1, p['day'] ?? 1, p['hour'] ?? 0, p['minute'] ?? 0)
}
/** The date on the calendar there, as in 2026-12-30. */
export const dayIn = (timezone: string, at: Date) => new Date(wall(at.getTime(), timezone)).toISOString().slice(0, 10)
/** The moment when the clock on the wall shows this. When clocks change, a time can come twice, or never: then it is the moment of the change. */
function moment(shown: number, timezone: string, twice: 'first' | 'last'): number {
  const tries = [shown - DAY, shown + DAY].map((near) => shown - (wall(near, timezone) - near)), real = tries.filter((t) => wall(t, timezone) === shown)
  return real.length && twice === 'first' ? Math.min(...real) : Math.max(...(real.length ? real : tries))
}

/** Every time it is open, from the day before `now`. */
function* openings(b: BranchFacts, now: Date): Generator<{ from: number; to: number }> {
  const today = Math.floor(wall(now.getTime(), b.timezone) / DAY) * DAY
  for (let n = -1; n <= DAYS_AHEAD; n++) {
    const day = today + n * DAY, date = new Date(day).toISOString().slice(0, 10), special = b.specialDays.find((s) => s.date === date)
    const hours = !special ? b.hours.filter((h) => h.dayOfWeek === new Date(day).getUTCDay()) : special.isClosed || special.opensMin === null || special.closesMin === null ? [] : [{ opensMin: special.opensMin, closesMin: special.closesMin }]
    for (const h of hours.toSorted((x, y) => x.opensMin - y.opensMin)) yield { from: moment(day + h.opensMin * MINUTE, b.timezone, 'first'), to: moment(day + h.closesMin * MINUTE, b.timezone, 'last') }
  }
}
/** By its hours, also for a time in the future that somebody wants to order for. A pause is for now only. */
export function hasHours(b: BranchFacts, at: Date): boolean {
  for (const o of openings(b, at)) { if (o.from > at.getTime()) return false; if (at.getTime() < o.to) return true }
  return false
}
export const isOpen = (b: BranchFacts, now: Date) => b.isActive && !b.isPaused && hasHours(b, now)
/** Empty when it is open, when nobody knows because staff paused it, or when it stays closed for a month. */
export function nextOpening(b: BranchFacts, now: Date): Date | null {
  if (!b.isActive || b.isPaused || hasHours(b, now)) return null
  for (const o of openings(b, now)) if (o.from > now.getTime()) return new Date(o.from)
  return null
}

/** Times to order for: quarters of an hour, a week ahead. The first one leaves time to make the food, after now and after opening. The last one ends when the doors close. */
export function slots(b: BranchFacts, prepMinutes: number, now: Date): { startsAt: Date; endsAt: Date }[] {
  if (!b.isActive) return []
  const size = 15 * MINUTE, prep = prepMinutes * MINUTE, until = now.getTime() + 7 * DAY, starts = new Set<number>()
  for (const o of openings(b, now)) for (let t = Math.ceil((Math.max(o.from, now.getTime()) + prep) / size) * size; t + size <= o.to && t <= until; t += size) starts.add(t)
  return [...starts].toSorted((x, y) => x - y).map((t) => ({ startsAt: new Date(t), endsAt: new Date(t + size) }))
}

const radians = (degrees: number) => (degrees * Math.PI) / 180
/** In a straight line over the globe. */
export function distanceKm(a: Place, b: Place): number {
  const h = Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}
/** The nearest branch that reaches this place, or none. Whether it is open now is asked after that, so that the guest hears which one is closed. */
export function branchFor<T extends Pick<BranchFacts, 'id' | 'isActive' | 'acceptsDelivery' | 'deliveryKm' | 'latitude' | 'longitude'>>(branches: readonly T[], to: Place, reaches = (b: T) => distanceKm(b, to) <= b.deliveryKm): T | undefined {
  return branches.filter((b) => b.isActive && b.acceptsDelivery && reaches(b)).map((b) => ({ b, km: distanceKm(b, to) })).toSorted((x, y) => x.km - y.km || (x.b.id < y.b.id ? -1 : 1))[0]?.b
}

const DAY_MIN = 1440, WEEK = 7 * DAY_MIN
/** What is wrong with these hours, or nothing. Hours after midnight belong to the evening before, and Saturday night goes into Sunday. */
export function hoursProblem(weekly: readonly Hours[]): 'length' | 'overlap' | undefined {
  if (weekly.some((h) => h.closesMin <= h.opensMin || h.closesMin > h.opensMin + DAY_MIN)) return 'length'
  const spans = weekly.map((h) => ({ from: h.dayOfWeek * DAY_MIN + h.opensMin, to: h.dayOfWeek * DAY_MIN + h.closesMin })).sort((a, b) => a.from - b.from), first = spans[0]
  if (first && spans.some((s, i) => s.to > (spans[i + 1]?.from ?? first.from + WEEK))) return 'overlap'
}

type PlanSpot = { id: string; kind: string; x: number; y: number; w: number; h: number; turn: number; tableId?: string }
type PlanTable = { id: string; number: string; seats: number }
/** The same rules as on the screen where the plan is drawn. */
export function planProblem(floors: readonly { id: string; w: number; h: number; spots: readonly PlanSpot[] }[], tables: readonly PlanTable[]): 'noFloor' | 'size' | 'number' | 'place' | undefined {
  const spots = floors.flatMap((f) => f.spots), placed = spots.filter((s) => s.kind === 'TABLE').map((s) => s.tableId), twice = (list: readonly unknown[]) => new Set(list).size < list.length
  if (!floors.length) return 'noFloor'
  if (floors.some((f) => !(f.w >= 100 && f.w <= 100_000 && f.h >= 100 && f.h <= 100_000)) || spots.some((s) => ![s.x, s.y, s.w, s.h, s.turn].every(Number.isFinite) || s.w < 10 || s.h < 10)) return 'size'
  if (tables.some((t) => !t.number) || twice(tables.map((t) => t.number))) return 'number'
  if (twice([...floors.map((f) => f.id), ...spots.map((s) => s.id)]) || twice(placed) || twice(tables.map((t) => t.id)) || placed.some((id) => !tables.some((t) => t.id === id)) || spots.some((s) => s.kind !== 'TABLE' && s.tableId)) return 'place'
}
