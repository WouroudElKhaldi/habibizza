import type { Schemas } from '@hbz/contracts'
import type { Bill, Call, Order, Payment, Session, Share } from '@hbz/fixtures'
import { lineFromServer } from './orders-from-server'

type Party = Schemas['TableSession']
const at = (x: string) => Date.parse(x)

/** The server did the sums. The screens only show them. */
function billFromServer(b: Schemas['Bill']): Bill {
  return {
    items: b.items.map((i) => ({ lineId: i.orderItemId, name: [i.name, i.nameAr ?? i.name], variantName: [i.variantName, i.variantNameAr ?? i.variantName], ...(i.guestId ? { guestId: i.guestId } : {}), ...(i.guestName ? { guestName: i.guestName } : {}), dueMinor: i.lineTotalMinor, coveredMinor: i.coveredMinor, paidMinor: i.paidMinor })),
    totals: b.totals, dueMinor: b.totals.totalMinor, paidMinor: b.paidMinor, reservedMinor: b.reservedMinor, remainingMinor: b.remainingMinor, adjustedMinor: b.adjustmentsMinor,
  }
}
/** A part that nobody paid in time holds no dishes any more. While Whish works on it, it still does. */
const counts = (s: Schemas['BillShare'], now: number) => s.status === 'PAID' || (s.status === 'LOCKED' && (s.method === 'WHISH' || s.method === 'ONLINE_CARD' || !s.expiresAt || at(s.expiresAt) > now))
const shareFromServer = (s: Schemas['BillShare']): Share => ({
  id: s.id, guestId: s.guestId ?? '', label: s.label, mode: s.mode, status: s.status === 'PAID' ? 'PAID' : 'LOCKED', method: s.method === 'ONLINE_CARD' ? 'WHISH' : s.method ?? 'CASH_AT_TABLE', amountMinor: s.amountMinor, tipMinor: s.tipMinor,
  items: s.items.map((i) => ({ lineId: i.orderItemId, minor: i.allocatedMinor })), at: 0,
})

/** A party at a table with its rounds and what was paid, as the screens of the staff know it. */
export function partyFromServer(p: Party, now = Date.now()): { session: Session; orders: Order[]; payments: Payment[] } {
  const free = new Set(p.bill.items.filter((i) => i.lineTotalMinor === 0).map((i) => i.orderItemId)), shares = p.bill.shares.filter((s) => counts(s, now)).map(shareFromServer), closedAt = p.closedAt ? at(p.closedAt) : undefined
  return {
    session: {
      id: p.id, tableId: p.tableId, status: p.status === 'CLOSED' ? 'CLOSED' : 'OPEN', code: p.joinCode, approved: p.approved, guests: p.guests.map((g) => ({ id: g.id, name: g.displayName, color: g.colorIndex, ...(g.byStaff ? { byStaff: true } : {}) })),
      basket: (p.cart?.items ?? []).map((i) => ({ id: i.id, pick: { productId: i.productId, size: 'ONE', choices: [], removed: [] }, qty: i.quantity })), basketVersion: p.cart?.version ?? 0, rounds: p.rounds.length, shares, openedAt: at(p.openedAt), ...(closedAt ? { closedAt } : {}), bill: billFromServer(p.bill),
    },
    orders: p.rounds.map((o): Order => {
      const made = at(o.createdAt), since = o.tracking.stageStartedAt ? at(o.tracking.stageStartedAt) : made
      return {
        id: o.id, number: Number(o.orderNumber), status: o.status, fulfilment: 'DINE_IN', source: 'QR_TABLE', tableNumber: p.tableNumber, sessionId: p.id, round: o.roundNumber ?? 1, contact: { name: p.guests[0]?.displayName ?? '', phone: '' },
        lines: o.items.map((i) => { const l = lineFromServer(i, since); return { ...l, ...(i.guestId ? { guestId: i.guestId } : {}), ...(free.has(l.id) && l.totalMinor > 0 ? { gift: true, totalMinor: 0 } : {}) } }), quote: o.totals, adjustedMinor: o.totals.adjustmentsMinor ?? 0,
        payment: { method: 'CASH_AT_TABLE', status: o.paymentStatus === 'CAPTURED' ? 'CAPTURED' : 'UNPAID' }, createdAt: made, dueAt: made, etaMin: 0, stageStartedAt: since, stageExpectedSec: o.tracking.stageExpectedSec ?? 0, history: o.timeline.map((h) => ({ status: h.status, at: at(h.at), by: '' })), auto: false,
      }
    }),
    payments: shares.filter((s) => s.status === 'PAID').map((s): Payment => ({ id: s.id, at: closedAt ?? now, label: `Table ${p.tableNumber} · ${s.label}`, method: s.method, status: 'CAPTURED', by: '', refundedMinor: 0, amountMinor: s.amountMinor, tipMinor: s.tipMinor, sessionId: p.id })),
  }
}

const kinds: Record<Schemas['ServiceRequest']['type'], Call['kind']> = { CALL_WAITER: 'WAITER', WATER: 'WATER', BILL: 'BILL', CASH: 'CASH', CLEAN: 'CLEAN', OTHER: 'OTHER' }
export const callFromServer = (r: Schemas['ServiceRequest']): Call => ({ id: r.id, sessionId: r.sessionId, tableNumber: r.tableNumber, guestName: r.guestName ?? '', kind: kinds[r.type], at: at(r.createdAt), ...(r.shareId ? { shareId: r.shareId } : {}), ...(r.note ? { note: r.note } : {}) })

/** "03 123 456" as it is typed at the till. The server wants the country in front. */
export function phoneOut(typed: string): string {
  const n = typed.replace(/[\s()/.-]/g, '')
  return !n || n.startsWith('+') ? n : n.startsWith('00') ? `+${n.slice(2)}` : `+961${n.replace(/^0/, '')}`
}
