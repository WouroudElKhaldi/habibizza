import type { Fulfilment, Order, OrderLine, OrderStatus, Stage } from '@hbz/fixtures'

/** What the customer sees. PREP: pizza is being put together. BOX is a plate at the table, RIDE is the walk to the table. */
export const showStages = ['PREP', 'OVEN', 'SLICE', 'BOX', 'RIDE', 'DONE'] as const
export type ShowStage = (typeof showStages)[number]
/** Statuses with a still page instead of the show. */
export type StillStatus = Extract<OrderStatus, 'PENDING' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'PAYMENT_FAILED'>

export type TrackedOrder = Pick<Order, 'status' | 'fulfilment' | 'stageStartedAt' | 'stageExpectedSec' | 'createdAt'> & { lines: Pick<OrderLine, 'stage' | 'voided'>[] }
export type View =
  | { kind: 'still'; status: StillStatus }
  | { kind: 'show'; stage: ShowStage; progress: number; late: boolean; remainingSec: number }

/** It never claims to be finished before the kitchen says so. */
export const LATE_CAP = 0.95
/** Rest of a stage that ended early. */
export const CATCH_UP_MS = 400
export const CUTS = 5
/** Only a ticket for an order made just now is printed; opening an older order goes straight to its stage. */
export const TICKET_FRESH_MS = 15_000

const kitchenOrder: Stage[] = ['QUEUED', 'OVEN', 'SLICE', 'PACK', 'READY', 'SERVED']
const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** BR-52: the order is as far as its slowest dish. Voided dishes do not count. */
export function slowest(lines: TrackedOrder['lines']): Stage {
  const at = lines.filter((l) => !l.voided).map((l) => kitchenOrder.indexOf(l.stage))
  return at.length ? kitchenOrder[Math.min(...at)] ?? 'QUEUED' : 'QUEUED'
}

function readyStage(f: Fulfilment): ShowStage {
  return f === 'DELIVERY' ? 'BOX' : f === 'PICKUP' ? 'DONE' : 'RIDE'
}

export function stageOf(o: TrackedOrder): ShowStage | null {
  switch (o.status) {
    case 'CONFIRMED': return 'PREP'
    case 'PREPARING': {
      const s = slowest(o.lines)
      if (s === 'QUEUED') return 'PREP'
      if (s === 'PACK') return 'BOX'
      if (s === 'OVEN' || s === 'SLICE') return s
      return s === 'SERVED' && o.fulfilment === 'DINE_IN' ? 'DONE' : readyStage(o.fulfilment)
    }
    case 'READY': return o.fulfilment === 'DINE_IN' && slowest(o.lines) === 'SERVED' ? 'DONE' : readyStage(o.fulfilment)
    case 'OUT_FOR_DELIVERY': return 'RIDE'
    case 'DELIVERED': return 'DONE'
    default: return null
  }
}

/** Real time up to 90 %, then slower and slower, never past 95 %. */
export function progressAt(startedAt: number, expectedSec: number, now: number) {
  const raw = expectedSec > 0 ? Math.max(0, (now - startedAt) / (expectedSec * 1000)) : 1
  if (!Number.isFinite(raw)) return 0
  return raw <= 0.9 ? raw : Math.min(LATE_CAP, 0.9 + 0.05 * (1 - Math.exp(-(raw - 0.9) / 0.05)))
}

export function viewOf(o: TrackedOrder, now: number): View {
  const stage = stageOf(o)
  if (!stage) return { kind: 'still', status: o.status as StillStatus }
  const waitingForRider = stage === 'BOX' && (o.status === 'READY' || slowest(o.lines) === 'READY')
  if (stage === 'DONE' || waitingForRider) return { kind: 'show', stage, progress: 1, late: false, remainingSec: 0 }
  const end = o.stageStartedAt + o.stageExpectedSec * 1000
  return {
    kind: 'show', stage, progress: progressAt(o.stageStartedAt, o.stageExpectedSec, now),
    late: o.stageExpectedSec > 0 && now > end, remainingSec: Math.max(0, Math.ceil((end - now) / 1000)),
  }
}

/** Everything the pictures need. Opening late simply starts from this pose, so nothing is replayed. */
export type Pose = { build: number; bake: number; turns: number; cuts: number; packed: number; moved: number; sealed: number }
export function poseOf(stage: ShowStage, progress: number): Pose {
  const at = showStages.indexOf(stage)
  const p = clamp(progress)
  const past = (s: ShowStage) => (at > showStages.indexOf(s) ? 1 : 0)
  return {
    build: stage === 'PREP' ? 0.2 + 0.65 * p : 0.85,
    bake: stage === 'OVEN' ? p : past('OVEN'),
    turns: stage === 'OVEN' ? (p >= 0.25 ? 1 : 0) + (p >= 0.66 ? 1 : 0) : past('OVEN') * 2,
    cuts: stage === 'SLICE' ? Math.min(CUTS, Math.floor(p * (CUTS + 0.5)) + 1) : past('SLICE') * CUTS,
    packed: at >= showStages.indexOf('BOX') ? 1 : 0,
    moved: stage === 'RIDE' ? 1 : 0,
    sealed: stage === 'DONE' ? 1 : 0,
  }
}

/** Dine-in receipts print at payment (owner's rule), so only takeaway orders get the ticket here. */
export function printsTicket(o: TrackedOrder, now: number, sawItPending: boolean) {
  if (o.fulfilment === 'DINE_IN') return false
  const stage = stageOf(o)
  if (stage === null || stage === 'DONE') return false
  return sawItPending || now - o.createdAt < TICKET_FRESH_MS
}

/** BR-32: while PENDING, or CONFIRMED with nothing in the oven yet. */
export const canCancel = (o: TrackedOrder) =>
  o.status === 'PENDING' || (o.status === 'CONFIRMED' && o.lines.every((l) => l.voided || l.stage === 'QUEUED'))

export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec) % 60).padStart(2, '0')}`
