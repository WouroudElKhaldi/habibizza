import type { Order, Payment, Text, World } from '@/lib/api'
import { live } from '@/orders/order'
import type { Range, Reported } from './money-from-server'

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0)
export const net = (p: Payment) => p.amountMinor - Math.min(p.refundedMinor, p.amountMinor)
const taken = (p: Payment) => p.status === 'CAPTURED' || p.status === 'REFUNDED'
export type { Range, Reported } from './money-from-server'
/** Everything the reports say, worked out from payments and orders on this screen only. */
export function report(w: World, now: number, days: Range): Reported {
  const today = dayStart(now), from = new Date(today).setDate(new Date(today).getDate() - (days - 1))
  const pays = w.payments.filter((p) => taken(p) && p.at >= from), orders = w.orders.filter((o) => o.createdAt >= from && !['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'].includes(o.status))
  const sales = pays.reduce((a, p) => a + net(p), 0)
  const time = orders.map(minutesToReady).filter((m): m is number => m !== null)
  const byDay = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - (6 - i)); const at = d.getTime(); return { at, minor: w.payments.filter((p) => taken(p) && dayStart(p.at) === at).reduce((a, p) => a + net(p), 0) } })
  const dishes = new Map<string, { name: Text; n: number; minor: number }>()
  for (const l of orders.flatMap(live)) { const e = dishes.get(l.name[0]) ?? { name: l.name, n: 0, minor: 0 }; e.n += l.qty; e.minor += l.totalMinor; dishes.set(l.name[0], e) }
  const methods = new Map<Payment['method'], number>()
  for (const p of pays) methods.set(p.method, (methods.get(p.method) ?? 0) + net(p))
  return {
    sales, tips: pays.reduce((a, p) => a + p.tipMinor, 0), refunds: pays.reduce((a, p) => a + p.refundedMinor, 0), orders: orders.length, average: orders.length ? Math.round(orders.reduce((a, o) => a + o.quote.totalMinor, 0) / orders.length) : 0,
    minutes: time.length ? Math.round(time.reduce((a, m) => a + m, 0) / time.length) : null, byDay,
    dishes: [...dishes.values()].sort((a, b) => b.n - a.n), methods: [...methods].sort((a, b) => b[1] - a[1]),
  }
}
function minutesToReady(o: Order) { const at = o.history.find((h) => h.status === 'READY')?.at; return at ? Math.round((at - o.createdAt) / 60_000) : null }
export const lateNow = (w: World, now: number) => w.orders.filter((o) => ['CONFIRMED', 'PREPARING'].includes(o.status) && o.dueAt < now && (!o.scheduledFor || o.scheduledFor < now))
