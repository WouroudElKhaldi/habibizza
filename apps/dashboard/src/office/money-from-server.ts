import type { Schemas } from '@hbz/contracts'
import type { Cash, Drawer, Payment, Refund } from '@hbz/fixtures'
import type { Text } from '@hbz/shared'

export type Range = 1 | 7
export type Reported = { sales: number; tips: number; refunds: number; orders: number; average: number; /** From order to ready. */ minutes: number | null; byDay: { at: number; minor: number }[]; dishes: { name: Text; n: number; minor: number }[]; methods: [Payment['method'], number][] }
/** "#1042" of the server is "Order 1042" on the screen. */
export const labelOf = (label: string) => label.replace(/^#/, 'Order ')
const cash = (a: Record<string, string>): Cash => ({ USD: Number(a['USD'] ?? 0), LBP: Number(a['LBP'] ?? 0) })
const states: Record<Schemas['StaffPayment']['status'], Payment['status']> = { PENDING: 'PENDING', REQUIRES_ACTION: 'PENDING', AUTHORIZED: 'PENDING', CAPTURED: 'CAPTURED', PARTIALLY_REFUNDED: 'CAPTURED', REFUNDED: 'REFUNDED', FAILED: 'FAILED', CANCELLED: 'FAILED' }
export function paymentFromServer(p: Schemas['StaffPayment']): Payment {
  return {
    id: p.id, at: Date.parse(p.capturedAt ?? p.createdAt), label: labelOf(p.label), method: p.method as Payment['method'], status: states[p.status], by: p.takenBy?.fullName ?? '', refundedMinor: p.refundedMinor, leftMinor: p.refundableMinor,
    // The server writes one sum with the tip inside.
    amountMinor: p.amountMinor - p.tipMinor, tipMinor: p.tipMinor, ...(p.tendered ? { tendered: cash(p.tendered) } : {}),
  }
}
export function refundFromServer(r: Schemas['StaffRefund']): Refund {
  return {
    id: r.id, paymentId: r.paymentId, amountMinor: r.amountMinor, reason: r.reason, at: Date.parse(r.createdAt), label: labelOf(r.label), byHand: r.byHand,
    status: r.status === 'APPROVED' ? 'PROCESSING' : r.status, requestedBy: r.requestedBy?.id ?? '', ...(r.decidedBy ? { decidedBy: r.decidedBy.id } : {}),
  }
}
export function drawerFromServer(s: Schemas['CashShift'], staffId: string): Drawer {
  return { id: s.id, staffId, openedAt: Date.parse(s.openedAt), ...(s.closedAt ? { closedAt: Date.parse(s.closedAt) } : {}), float: cash(s.openingFloat), moves: [], expected: s.expectedCash && cash(s.expectedCash), ...(s.countedCash ? { counted: cash(s.countedCash) } : {}) }
}

/** When this day began in Lebanon. The clocks change at midnight there, so a day can begin at one o'clock. */
export function dayStarts(date: string): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }), summer = new Date(`${date}T00:00:00+03:00`)
  return (day.format(summer) === date ? summer : new Date(`${date}T00:00:00+02:00`)).toISOString()
}
type Row = Record<string, string | number | null>
const rowsOf = (r: Schemas['Report'] | undefined): Row[] => (r?.rows ?? []).map((x) => Object.fromEntries((r?.columns ?? []).map((c, i) => [c, x[i] ?? null])))
const n = (v: string | number | null | undefined) => Number(v ?? 0), sum = (rows: Row[], c: string) => rows.reduce((a, r) => a + n(r[c]), 0)
/** The three reports of the server as the one the screens show. `sales` always holds seven days, for the bars. */
export function reportFromServer(days: Range, sales: Schemas['Report'], payments?: Schemas['Report'], products?: Schemas['Report']): Reported {
  const week = rowsOf(sales), mine = week.slice(-days), orders = sum(mine, 'orders'), timed = mine.filter((r) => r['minutesToReady'] !== null), weight = sum(timed, 'orders')
  return {
    sales: sum(mine, 'salesMinor'), tips: sum(mine, 'tipsMinor'), refunds: sum(mine, 'refundedMinor'), orders, average: orders ? Math.round(mine.reduce((a, r) => a + n(r['averageMinor']) * n(r['orders']), 0) / orders) : 0,
    minutes: weight ? Math.round(timed.reduce((a, r) => a + n(r['minutesToReady']) * n(r['orders']), 0) / weight) : null,
    byDay: week.map((r) => ({ at: new Date(`${r['date']}T00:00:00`).getTime(), minor: n(r['salesMinor']) })),
    dishes: rowsOf(products).map((r) => ({ name: [String(r['name']), String(r['nameAr'] ?? r['name'])], n: n(r['sold']), minor: n(r['minor']) })),
    methods: rowsOf(payments).map((r) => [r['method'] as Payment['method'], n(r['salesMinor'])]),
  }
}
