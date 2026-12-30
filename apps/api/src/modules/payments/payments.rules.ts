import type { PaymentStatus } from '../../generated/prisma/enums.ts'
import type { Answer } from './provider.ts'

/** Nobody opened or finished the link in this time: it is over, and the guest may try again. Unknown is not over. */
export const LINK_MINUTES = 30
const open: readonly PaymentStatus[] = ['PENDING', 'REQUIRES_ACTION', 'AUTHORIZED']
export const isOpen = (s: PaymentStatus) => open.includes(s)
/** Money that is in our books. */
export const isPaid = (s: PaymentStatus) => ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(s)

export type PaymentFacts = {
  status: PaymentStatus; amountMinor: bigint; currency: string; failureCode: string | null; capturedAt: Date | null; ageMinutes: number
  /** The order or the part of the bill still waits for money, and nobody else has paid it. */
  wanted: boolean
}
export type Step = 'NOTHING' | 'CAPTURE' | 'LATE' | 'FAIL' | 'EXPIRE' | 'MISMATCH' | 'STILL_UNKNOWN'
/** What an answer of the provider changes. The same answer a second time changes nothing. */
export function decide(p: PaymentFacts, a: Answer): Step {
  if (p.capturedAt || p.failureCode === 'AMOUNT_MISMATCH') return 'NOTHING'
  if (a.status === 'CAPTURED') return a.amountMinor !== p.amountMinor || a.currency !== p.currency ? 'MISMATCH' : p.wanted ? 'CAPTURE' : 'LATE'
  if (!isOpen(p.status)) return 'NOTHING'
  if (a.status === 'FAILED' || a.status === 'REFUNDED') return 'FAIL'
  if (p.ageMinutes < LINK_MINUTES) return 'NOTHING'
  return a.status === 'PENDING' ? 'EXPIRE' : p.failureCode === 'UNKNOWN' ? 'NOTHING' : 'STILL_UNKNOWN'
}
/** Seconds until the next question. Someone is looking at the screen at first; later only money that comes too late is left to find. */
export function nextCheck(status: PaymentStatus, ageMinutes: number): number | undefined {
  if (isPaid(status)) return undefined
  if (isOpen(status)) return ageMinutes < 3 ? 5 : ageMinutes < LINK_MINUTES ? 30 : 600
  return ageMinutes < 48 * 60 ? 3_600 : undefined
}

/** What can still be given back. Requests that wait count too, or two of them together would be more than was paid. */
export const refundable = (paid: bigint, refunds: readonly { status: string; amountMinor: bigint }[]) => refunds.reduce((left, r) => (r.status === 'DENIED' || r.status === 'FAILED' ? left : left - r.amountMinor), paid)
