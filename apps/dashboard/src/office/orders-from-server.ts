import type { Schemas } from '@hbz/contracts'
import { ingredients, learnIngredients, type Order, type OrderLine, type PayStatus, type Source } from '@hbz/fixtures'
import type { Text } from '@hbz/shared'

type Staff = Schemas['StaffOrder']
const both = (en: string, ar: string | null | undefined): Text => [en, ar ?? en], at = (x: string | null | undefined) => (x ? Date.parse(x) : 0)
const empty = { subtotalMinor: 0, discountMinor: 0, deliveryFeeMinor: 0, serviceChargeMinor: 0, taxMinor: 0, taxIncludedMinor: 0, tipMinor: 0, totalMinor: 0, currency: 'USD' }

/** Cash that nobody has taken yet is not a payment under way: the guest pays when the food is there. */
function paid(method: string | null, status: string | null): PayStatus {
  if (status === 'CAPTURED' || status === 'PARTIALLY_REFUNDED') return 'CAPTURED'
  if (status === 'REFUNDED' || status === 'FAILED') return status
  if (method?.startsWith('CASH') || !status || status === 'CANCELLED') return 'UNPAID'
  return 'PENDING'
}
const method = (m: string | null): Order['payment']['method'] => (m === 'ONLINE_CARD' ? 'WHISH' : (m ?? 'CASH_AT_TABLE') as Order['payment']['method'])

export const lineFromServer = (l: Schemas['OrderLine'], since: number): OrderLine => ({
  // Both names of a half and half are already in the name, so there is no second pizza to look up.
  id: l.id, pick: { productId: '', size: 'ONE', choices: [], removed: [] }, qty: l.quantity, name: both(l.productName, l.productNameAr), variantName: both(l.variantName, l.variantNameAr),
  labels: l.choices.map((c, i) => both(c, l.choicesAr[i])), removed: l.removed.map((r, i) => both(r, l.removedAr[i])), unitMinor: l.unitPriceMinor, totalMinor: l.lineTotalMinor, stage: l.kitchenStage, stageAt: since,
  ...(l.guestName ? { guestName: l.guestName } : {}), allergens: l.allergens, halal: l.isHalal, haram: l.containsHaram,
})

/** An order as the order desk, the till and the riders see it. */
export function orderFromServer(s: Staff, prepMin: number): Order {
  const { order: o } = s, made = at(o.createdAt), to = s.deliveryAddress as Partial<Schemas['Address']> | null, d = s.delivery
  return {
    id: o.id, number: Number(o.orderNumber), status: o.status, fulfilment: o.fulfilment, source: (s.source === 'WEB' ? 'APP' : s.source) as Source, contact: { name: s.contactName ?? '', phone: s.contactPhone ?? '' }, version: s.version,
    ...(s.tableNumber ? { tableNumber: s.tableNumber } : {}), ...(o.roundNumber ? { round: o.roundNumber } : {}), ...(s.note ? { note: s.note } : {}), ...(s.scheduledFor ? { scheduledFor: at(s.scheduledFor) } : {}),
    ...(to ? { address: { id: o.id, label: to.label ?? '', line1: [to.line1, to.line2].filter(Boolean).join(', '), area: to.area ?? '', city: to.city ?? '', inZone: true, ...(to.instructions ? { instructions: to.instructions } : {}), ...(typeof to.latitude === 'number' && typeof to.longitude === 'number' ? { latitude: to.latitude, longitude: to.longitude } : {}) } } : {}),
    lines: o.items.map((l) => lineFromServer(l, at(o.tracking.stageStartedAt) || made)), quote: o.totals, payment: { method: method(o.paymentMethod), status: paid(o.paymentMethod, o.paymentStatus) },
    createdAt: made, dueAt: at(s.dueAt), etaMin: prepMin, history: s.history.map((h) => ({ status: h.toStatus, at: at(h.at), by: h.actor, ...(h.reason ? { reason: h.reason } : {}) })),
    ...(o.fulfilment === 'DELIVERY' ? { delivery: { ...(d ? { id: d.id } : {}), status: d?.status ?? 'UNASSIGNED', code: '', ...(d?.riderUserId ? { riderId: d.riderUserId } : {}), ...(d?.riderName ? { riderName: d.riderName } : {}) } } : {}),
    stageStartedAt: at(o.tracking.stageStartedAt) || made, stageExpectedSec: o.tracking.stageExpectedSec ?? 0, auto: false,
  }
}

/** A choice whose ingredient has left the kitchen still has its name. */
function keyOf(c: Schemas['KitchenItem']['choices'][number]): string {
  if (c.key && ingredients.has(c.key)) return c.key
  const key = c.key ?? `named:${c.name}`
  if (!ingredients.has(key)) learnIngredients([{ key, name: c.name, nameAr: c.nameAr, kind: '', dietaryTags: [], allergens: [] }])
  return key
}
function kitchenLine(i: Schemas['KitchenItem']): OrderLine {
  const added = i.choices.filter((c) => !c.isRemoval).map((c) => ({ key: keyOf(c), portion: c.portion, intensity: c.intensity })), kind = (k: string) => ingredients.get(k)?.kind, of = (x: string) => added.find((c) => kind(c.key) === x)?.key, crust = of('crust'), sauce = of('sauce'), gone = i.choices.filter((c) => c.isRemoval)
  return {
    id: i.id, qty: i.quantity, name: both(i.name, i.nameAr), variantName: both(i.variantName, i.variantNameAr), labels: [], removed: gone.map((c) => both(c.name, c.nameAr)), unitMinor: 0, totalMinor: 0, stage: i.stage, stageAt: at(i.stageChangedAt), next: i.nextStage,
    pick: { productId: i.productId ?? '', size: 'ONE', choices: added.filter((c) => c.key !== crust && c.key !== sauce), removed: gone.flatMap((c) => c.key ?? []), ...(crust ? { crust } : {}), ...(sauce ? { sauce } : {}), ...(i.otherHalfProductId ? { other: i.otherHalfProductId } : {}) },
    ...(i.note ? { note: i.note } : {}), ...(i.guestName ? { guestName: i.guestName } : {}), allergens: i.allergens, halal: i.isHalal, haram: i.containsHaram,
  }
}
/** The queue comes dish by dish. The cook reads it order by order. */
export function ticketsFromServer(items: Schemas['KitchenItem'][]): Order[] {
  const orders = new Map<string, Schemas['KitchenItem'][]>()
  for (const i of items) { orders.set(i.orderId, [...(orders.get(i.orderId) ?? []), i]) }
  return [...orders].flatMap(([id, dishes]): Order[] => {
    const i = dishes[0]
    if (!i) return []
    const made = at(i.orderedAt)
    return [{
      id, number: Number(i.orderNumber), status: dishes.every((x) => x.stage === 'READY' || x.stage === 'SERVED') ? 'READY' : 'PREPARING', fulfilment: i.fulfilment, source: 'APP', contact: { name: '', phone: '' }, ...(i.tableNumber ? { tableNumber: i.tableNumber } : {}), ...(i.roundNumber ? { round: i.roundNumber } : {}), ...(i.orderNote ? { note: i.orderNote } : {}),
      lines: dishes.map(kitchenLine), quote: empty, payment: { method: 'CASH_AT_TABLE', status: 'UNPAID' }, createdAt: made, dueAt: at(i.dueAt), etaMin: 0, history: [],
      stageStartedAt: made, stageExpectedSec: 0, auto: false,
    }]
  })
}
