import type { Halal, Text } from '@hbz/shared'
import { billOf, lineAvailable, priceOf, quoteLines, visibleProducts, type Line, type OrderLine, type Pick, type Product, type World } from '@hbz/fixtures'

/** The one place that touches the shared price and menu helpers, so a change there is a change in one file here. */
export const menuOf = (w: World): Product[] => (w.demo.screen === 'empty' ? [] : visibleProducts(w))
export const plainPick = (p: Product): Pick => ({ productId: p.id, size: (p.variants.find((v) => v.isDefault) ?? p.variants[0])?.code ?? 'ONE', choices: [], removed: [] })
export const pickPrice = (w: World, pick: Pick): number => priceOf(w, pick)
export const pickAvailable = (w: World, pick: Pick) => lineAvailable(w, pick).length === 0
/** The demo switch "sold out" shows the state on the first two dishes without touching real stock. */
export const unavailable = (w: World, p: Product) => !pickAvailable(w, plainPick(p)) || (w.demo.screen === 'soldout' && menuOf(w).slice(0, 2).some((x) => x.id === p.id))
export const basketQuote = (w: World, lines: Line[]) => quoteLines(w, lines, { fulfilment: 'DINE_IN' })
/** Money is kept for someone for ten minutes (BR-45). Whoever pays next may take it after that, so the bill must not call it covered any longer. */
export const HOLD = 10 * 60_000
export function withoutOldShares(w: World, sessionId: string, now: number): World {
  const s = w.sessions[sessionId], old = s?.shares.some((x) => x.status !== 'PAID' && now - x.at >= HOLD)
  return s && old ? { ...w, sessions: { ...w.sessions, [sessionId]: { ...s, shares: s.shares.filter((x) => x.status === 'PAID' || now - x.at < HOLD) } } } : w
}
/** `openMinor`: neither paid nor being paid by someone, so this is what a guest can still take. */
export function sessionBill(w: World, sessionId: string) {
  const bill = billOf(w, sessionId)
  const lines = new Map(w.orders.filter((o) => o.sessionId === sessionId).flatMap((o) => o.lines).map((l) => [l.id, l]))
  const items = bill.items.map((i) => { const l = lines.get(i.lineId); return { ...i, qty: l?.qty ?? 1, halal: halalOfLine(l), ...(l ? { name: dishName(w, l) } : {}) } })
  return { ...bill, items, openMinor: Math.max(0, bill.remainingMinor - bill.reservedMinor) }
}
/** As it was ordered. A dish that nobody can look up is not called halal. */
export const halalOfLine = (l?: OrderLine): Halal => (l?.halal ? { status: 'HALAL' } : { status: 'NOT_HALAL', because: l?.haram ?? [] })
/** A half-and-half carries both names. */
export function dishName(w: World, line: { name: Text; pick: Pick }): Text {
  const other = w.products.find((p) => p.id === line.pick.other)
  return other ? [`${line.name[0]} + ${other.name[0]}`, `${line.name[1]} + ${other.name[1]}`] : line.name
}
