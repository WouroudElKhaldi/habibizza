import { unreadable } from '@hbz/tokens'
import { planProblem, starterPlan, type Plan } from './floor'
import { inDeliveryArea, pointOf } from './places'
import { allocate, lbpToUsd, splitEqually, toLbp, type Text } from '@hbz/shared'
import { branchOf, forAllBranches, ownSettings, partOf, putBack, viewOf, worksIn } from './branches'
import { allergensFor, contentsOf, fromCatalogue, halalFor, ingredient, ownSauce, uid, type Pick, type Product } from './menu'
import { lineLabels, priceOf, quoteLines, bestPromo } from './pricing'
import { emptyWorld, people, person, structuredCopy } from './seed'
import type { Action, Bill, Branch, BranchPart, Cash, Drawer, ErrorCode, Line, Order, OrderLine, OrderStatus, Payment, Result, Session, Share, Stage, Staff, Table, TableState, World } from './types'

let counter = 0
export const newId = () => uid(`${Date.now()}:${Math.random()}:${counter++}`)

// ---- permissions ---------------------------------------------------------------
export const permissionList: { key: string; group: Text; label: Text }[] = ([
  ['orders.read', 'Orders', 'الطلبات', 'See orders', 'رؤية الطلبات'], ['orders.create', 'Orders', 'الطلبات', 'Take orders at the till or table', 'تسجيل الطلبات'], ['orders.accept', 'Orders', 'الطلبات', 'Accept or reject online orders', 'قبول الطلبات أو رفضها'],
  ['orders.progress', 'Orders', 'الطلبات', 'Hand orders over', 'تسليم الطلبات'], ['orders.cancel', 'Orders', 'الطلبات', 'Cancel after accepting', 'الإلغاء بعد القبول'], ['orders.adjust', 'Orders', 'الطلبات', 'Void dishes and write off bills', 'إلغاء أطباق وشطب فواتير'],
  ['kitchen.read', 'Kitchen', 'المطبخ', 'See the kitchen screen', 'رؤية شاشة المطبخ'], ['kitchen.progress', 'Kitchen', 'المطبخ', 'Move dishes on', 'تحريك الأطباق'], ['menu.availability', 'Kitchen', 'المطبخ', 'Mark things as finished', 'تعليم ما نفد'],
  ['tables.read', 'Tables', 'الطاولات', 'See the floor', 'رؤية الصالة'], ['tables.serve', 'Tables', 'الطاولات', 'Serve tables', 'خدمة الطاولات'], ['tables.manage', 'Tables', 'الطاولات', 'Edit tables and QR codes', 'تعديل الطاولات ورموزها'],
  ['cash.shift', 'Money', 'المال', 'Open and close a drawer', 'فتح درج النقود وإغلاقه'], ['payments.take', 'Money', 'المال', 'Take payments', 'قبض المدفوعات'], ['payments.read', 'Money', 'المال', 'See payments', 'رؤية المدفوعات'], ['refunds.request', 'Money', 'المال', 'Ask for a refund', 'طلب استرداد'], ['refunds.approve', 'Money', 'المال', 'Approve refunds of others', 'الموافقة على استرداد الآخرين'], ['reports.read', 'Money', 'المال', 'See reports', 'رؤية التقارير'],
  ['deliveries.read', 'Delivery', 'التوصيل', 'See deliveries', 'رؤية التوصيلات'], ['deliveries.assign', 'Delivery', 'التوصيل', 'Give deliveries to riders', 'توزيع التوصيلات'], ['deliveries.progress', 'Delivery', 'التوصيل', 'Deliver', 'التوصيل'],
  ['menu.read', 'Menu', 'القائمة', 'See the menu editor', 'رؤية محرر القائمة'], ['menu.manage', 'Menu', 'القائمة', 'Add and edit pizzas', 'إضافة البيتزا وتعديلها'], ['menu.price', 'Menu', 'القائمة', 'Change prices', 'تغيير الأسعار'], ['media.upload', 'Menu', 'القائمة', 'Upload pictures', 'رفع الصور'],
  ['promotions.manage', 'Marketing', 'التسويق', 'Offers and codes', 'العروض والرموز'], ['looks.manage', 'Marketing', 'التسويق', 'Change the look in draft', 'تعديل المظهر كمسودة'], ['looks.publish', 'Marketing', 'التسويق', 'Publish the look', 'نشر المظهر'],
  ['settings.manage', 'Business', 'العمل', 'Change settings', 'تغيير الإعدادات'], ['branches.manage', 'Business', 'العمل', 'Hours and delivery zones', 'الدوام ومناطق التوصيل'], ['staff.manage', 'Business', 'العمل', 'Manage people', 'إدارة الموظفين'], ['roles.manage', 'Business', 'العمل', 'Decide what people may do', 'تحديد الصلاحيات'], ['devices.manage', 'Business', 'العمل', 'Pair devices', 'ربط الأجهزة'],
  ['shifts.own', 'Business', 'العمل', 'Clock in and out', 'تسجيل الدوام'], ['customers.read', 'Business', 'العمل', 'See customers', 'رؤية الزبائن'], ['audit.read', 'Business', 'العمل', 'See who changed what', 'رؤية سجل التغييرات'], ['support.manage', 'Business', 'العمل', 'Answer problems and reviews', 'الرد على المشاكل والتقييمات'],
] as const).map(([key, g, ga, l, la]) => ({ key, group: [g, ga] as const, label: [l, la] as const }))

/** The owner: always every permission, and nobody else can touch that. */
export const isOwner = (w: World, s?: Staff) => !!s && w.roles.some((r) => r.key === 'owner' && s.roleIds.includes(r.id))
export function permissionsOf(w: World, staffId: string, now = Date.now()): Set<string> {
  const s = w.staff.find((x) => x.id === staffId)
  if (!s || s.status !== 'ACTIVE') return new Set()
  if (!isOwner(w, s) && !worksIn(s, w.branch)) return new Set()
  if (isOwner(w, s)) return new Set(permissionList.map((p) => p.key)) // no switch and no exception makes the owner smaller
  const set = new Set(w.roles.filter((r) => s.roleIds.includes(r.id)).flatMap((r) => r.permissions))
  const live = s.overrides.filter((o) => !o.until || o.until > now)
  live.filter((o) => o.effect === 'ALLOW').forEach((o) => set.add(o.permission))
  live.filter((o) => o.effect === 'DENY').forEach((o) => set.delete(o.permission)) // a personal "deny" beats every "allow"
  if (s.branches?.length) forAllBranches.forEach((p) => set.delete(p)) // one menu for all: not for someone from one branch
  return set
}
export const can = (w: World, staffId: string, permission: string) => permissionsOf(w, staffId).has(permission)

/** Tax, currency, payments and sign-in count in every branch. Hours, delivery and address belong to one. */
export const maySetAll = (w: World, staffId: string) => can(w, staffId, 'settings.manage') && (isOwner(w, w.staff.find((s) => s.id === staffId)) || !w.staff.find((s) => s.id === staffId)?.branches?.length)

// ---- order rules ---------------------------------------------------------------
export const transitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED', 'PAYMENT_FAILED'], PAYMENT_FAILED: ['PENDING', 'CANCELLED'], CONFIRMED: ['PREPARING', 'CANCELLED'], PREPARING: ['READY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'PREPARING'], // PREPARING only through the kitchen's undo
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'], REJECTED: ['REFUNDED'], CANCELLED: ['REFUNDED'], DELIVERED: ['REFUNDED'], REFUNDED: [],
}
export const STAGES: Stage[] = ['QUEUED', 'OVEN', 'SLICE', 'PACK', 'READY', 'SERVED']
const rank = (s: Stage) => STAGES.indexOf(s)
const baked = (w: World, l: Line) => !!product(w, l.pick.productId)?.base.crust
/** Where a dish may go now: one step on, or one step back within 5 minutes. Things without an oven go straight to ready. */
export function nextStages(w: World, l: OrderLine, now = Date.now()): { on?: Stage; back?: Stage } {
  if (l.next !== undefined) return l.next ? { on: l.next } : {}
  const all: Stage[] = baked(w, l) ? STAGES : ['QUEUED', 'READY', 'SERVED'], o = w.orders.find((x) => x.lines.some((y) => y.id === l.id))
  // Only a dish at a table is served; the others are collected or delivered.
  const path = o && o.fulfilment !== 'DINE_IN' ? all.filter((s) => s !== 'SERVED') : all
  const i = path.indexOf(l.stage)
  return { on: path[i + 1], back: i > 0 && now - l.stageAt < 5 * 60_000 ? path[i - 1] : undefined }
}
const seconds: Partial<Record<Stage | OrderStatus, number>> = { PENDING: 20, CONFIRMED: 30, QUEUED: 30, OVEN: 90, SLICE: 24, PACK: 20, READY: 40, OUT_FOR_DELIVERY: 480 }

/** The only place that sets a status. */
function move(w: World, o: Order, to: OrderStatus, now: number, by: string, reason?: string): ErrorCode | null {
  if (!transitions[o.status].includes(to)) return 'ORDER_STATE_INVALID'
  o.status = to
  o.history.push({ status: to, at: now, by, ...(reason ? { reason } : {}) })
  picture(w, o, now, seconds[to] ?? 0)
  if (to === 'DELIVERED') o.lines.forEach((l) => { if (!l.voided) l.stage = 'SERVED' })
  return null
}
function picture(w: World, o: Order, now: number, sec: number) { o.stageStartedAt = now; o.stageExpectedSec = Math.max(1, sec / w.demo.speed) }
const live = (o: Order) => o.lines.filter((l) => !l.voided)
/** BR-52: the order shows its slowest dish. */
export const slowest = (o: Order): Stage => live(o).reduce<Stage>((s, l) => (rank(l.stage) < rank(s) ? l.stage : s), 'SERVED')
function rollUp(w: World, o: Order, now: number, by: string, before: Stage) {
  const s = slowest(o)
  if (o.status === 'CONFIRMED' && live(o).some((l) => rank(l.stage) > 0)) move(w, o, 'PREPARING', now, by)
  if (o.status === 'PREPARING' && rank(s) >= rank('READY')) move(w, o, 'READY', now, by)
  else if (o.status === 'READY' && rank(s) < rank('READY')) move(w, o, 'PREPARING', now, by, 'undo')
  if (o.status === 'READY' && o.fulfilment === 'DINE_IN' && s === 'SERVED') move(w, o, 'DELIVERED', now, by)
  if (s !== before && o.status === 'PREPARING') picture(w, o, now, seconds[s] ?? 30)
}
export function orderTitle(o: Order): Text {
  const table = o.fulfilment === 'DINE_IN', pickup = o.fulfilment === 'PICKUP', s = slowest(o)
  switch (o.status) {
    case 'PENDING': return table ? ['Waiting for the waiter', 'بانتظار النادل'] : ['Waiting for the restaurant', 'بانتظار المطعم']
    case 'CONFIRMED': return table ? ['Sent to the kitchen', 'أُرسل إلى المطبخ'] : ['Order placed', 'تم الطلب']
    case 'PREPARING': return s === 'SLICE' ? ['Slicing', 'قيد التقطيع'] : s === 'PACK' ? (table ? ['Plating', 'على الصحن'] : ['Boxing it up', 'في العلبة']) : s === 'QUEUED' ? ['In the kitchen', 'في المطبخ'] : ['In the oven', 'في الفرن']
    case 'READY': return table ? ['Coming to your table', 'في الطريق إلى طاولتك'] : pickup ? ['Ready to collect', 'جاهز للاستلام'] : ['Waiting for the rider', 'بانتظار السائق']
    case 'OUT_FOR_DELIVERY': return ['On its way', 'في الطريق']
    case 'DELIVERED': return table ? ['Served', 'تم التقديم'] : pickup ? ['Collected', 'تم الاستلام'] : ['Delivered', 'تم التوصيل']
    case 'PAYMENT_FAILED': return ['Payment did not go through', 'لم تتم عملية الدفع']
    case 'REJECTED': return ['The kitchen could not take it', 'تعذّر على المطبخ قبوله']
    case 'CANCELLED': return ['Cancelled', 'أُلغي']
    case 'REFUNDED': return ['Refunded', 'تم الاسترداد']
  }
}

// ---- reading -------------------------------------------------------------------
export const product = (w: World, id?: string): Product | undefined => w.products.find((p) => p.id === id)
export const visibleProducts = (w: World) => w.products.filter((p) => !w.hidden.includes(p.id))
export function sessionOf(w: World, token: string): { table: Table; session?: Session } | undefined {
  const table = w.tables.find((t) => t.token === token)
  return table && { table, session: table.sessionId ? w.sessions[table.sessionId] : undefined }
}
/** Names of what is missing; empty when it can be ordered (BR-50). */
export function lineAvailable(w: World, pick: Pick): Text[] {
  const p = product(w, pick.productId)
  if (!p) return [['this pizza', 'هذه البيتزا']]
  if (w.soldOutProducts.includes(p.id) || w.hidden.includes(p.id)) return [p.name]
  return contentsOf(p, pick, product(w, pick.other)).filter((k) => w.soldOut.includes(k)).map((k): Text => { const i = ingredient(k); return [i.name, i.nameAr] })
}
export function isOpen(w: World, now = Date.now()) {
  if (w.hours) return w.hours.openNow
  const h = new Date(now).getHours(), { openHour, closeHour, paused } = w.settings
  return !paused && branchOf(w)?.active !== false && w.demo.screen !== 'closed' && h >= openHour && h < closeHour
}
export function drawerExpected(d: Drawer): Cash {
  if (d.expected) return d.expected
  return d.moves.reduce((c, m) => { const k = m.kind === 'OUT' ? -1 : 1; return { USD: c.USD + k * m.cash.USD, LBP: c.LBP + k * m.cash.LBP } }, { ...d.float })
}
const sessionOrders = (w: World, id: string) => w.orders.filter((o) => o.sessionId === id && !['REJECTED', 'CANCELLED', 'REFUNDED'].includes(o.status))

/** When a dish is voided the rest is divided again. What someone already took keeps its price; the difference moves to dishes that are still open. */
function keepTaken(due: number[], taken: number[]): number[] {
  const out = due.map((d, i) => Math.max(d, taken[i] ?? 0))
  let over = out.reduce((a, b) => a + b, 0) - due.reduce((a, b) => a + b, 0)
  return out.map((d, i) => { const cut = Math.min(over, d - (taken[i] ?? 0)); over -= cut; return d - cut })
}
/** Bill of a table: every dish carries its fair part of tax, service and discount, so the parts always add up (BR-43, BR-44). */
export function billOf(w: World, sessionId: string): Bill {
  const s = w.sessions[sessionId]
  if (s?.bill) return s.bill
  const orders = sessionOrders(w, sessionId)
  const items = orders.flatMap((o) => {
    const lines = live(o)
    const taken = lines.map((l) => (s?.shares ?? []).flatMap((x) => x.items.filter((it) => it.lineId === l.id).map((it) => ({ minor: it.minor, paid: x.status === 'PAID' }))))
    const due = keepTaken(allocate(o.quote.totalMinor, lines.map((l) => l.totalMinor)), taken.map((t) => t.reduce((a, p) => a + p.minor, 0)))
    return lines.map((l, i) => {
      const parts = taken[i] ?? []
      return { lineId: l.id, name: l.name, variantName: l.variantName, guestId: l.guestId, guestName: l.guestName, dueMinor: due[i] ?? 0, coveredMinor: parts.reduce((a, p) => a + p.minor, 0), paidMinor: parts.filter((p) => p.paid).reduce((a, p) => a + p.minor, 0) }
    })
  })
  const sum = (k: keyof Order['quote']) => orders.reduce((a, o) => a + (o.quote[k] as number), 0)
  const due = items.reduce((a, i) => a + i.dueMinor, 0), paid = items.reduce((a, i) => a + i.paidMinor, 0), covered = items.reduce((a, i) => a + i.coveredMinor, 0)
  return {
    items, dueMinor: due, paidMinor: paid, reservedMinor: covered - paid, remainingMinor: due - paid, adjustedMinor: orders.reduce((a, o) => a + (o.adjustedMinor ?? 0), 0),
    totals: { subtotalMinor: sum('subtotalMinor'), discountMinor: sum('discountMinor'), deliveryFeeMinor: 0, serviceChargeMinor: sum('serviceChargeMinor'), taxMinor: sum('taxMinor'), taxIncludedMinor: sum('taxIncludedMinor'), tipMinor: (s?.shares ?? []).reduce((a, x) => a + x.tipMinor, 0), totalMinor: due, currency: w.settings.currency },
  }
}
export function tableState(w: World, t: Table): TableState {
  if (t.state) return t.state
  const s = t.sessionId ? w.sessions[t.sessionId] : undefined
  if (!s || s.status === 'CLOSED') return 'FREE'
  const calls = w.calls.filter((c) => c.sessionId === s.id && !c.done)
  if (calls.some((c) => c.kind === 'WAITER' || c.kind === 'WATER')) return 'NEEDS_HELP'
  if (calls.length || s.shares.length) return 'BILL'
  const orders = sessionOrders(w, s.id)
  if (!orders.length || s.basket.length) return 'ORDERING'
  return orders.every((o) => o.status === 'DELIVERED') ? 'EATING' : 'WAITING'
}

// ---- writing -------------------------------------------------------------------
class Refuse extends Error {
  code: ErrorCode
  detail?: Record<string, string | number>
  constructor(code: ErrorCode, detail?: Record<string, string | number>) { super(code); this.code = code; this.detail = detail }
}
const stop = (code: ErrorCode, detail?: Record<string, string | number>): never => { throw new Refuse(code, detail) }
const need = <X>(v: X | undefined | null, code: ErrorCode = 'NOT_FOUND'): X => (v === undefined || v === null ? stop(code) : v)

/** Two rights: one of them is enough. */
const permissionFor: Partial<Record<Action['type'], string | readonly string[]>> = {
  'staff.order': 'orders.create', 'order.accept': 'orders.accept', 'order.reject': 'orders.accept', 'order.stop': 'orders.cancel', 'order.handover': 'orders.progress', 'line.void': 'orders.adjust', 'order.discount': 'orders.adjust',
  'stock.set': 'menu.availability', 'product.stock': 'menu.availability', 'party.open': 'tables.serve', 'party.approve': 'tables.serve', 'party.move': 'tables.serve', 'party.close': ['tables.serve', 'payments.take'], 'guest.add': 'tables.serve', 'call.done': 'tables.serve',
  // Guests make their own parts too, without a name of the staff.
  'share.make': 'payments.take', 'share.drop': 'payments.take', 'cash.take': 'payments.take', 'qr.confirm': 'payments.take', 'drawer.move': 'payments.take', 'drawer.close': 'payments.take', 'drawer.closeFor': 'refunds.approve', 'drawer.open': 'payments.take', 'delivery.assign': 'deliveries.assign', 'delivery.step': 'deliveries.progress',
  'product.save': 'menu.manage', 'product.show': 'menu.manage', 'catalogue.import': 'menu.manage', 'promo.save': 'promotions.manage', 'settings.save': ['settings.manage', 'branches.manage'], 'look.draft': 'looks.manage', 'look.publish': 'looks.publish', 'look.back': 'looks.publish',
  'role.save': 'roles.manage', 'role.delete': 'roles.manage', 'staff.save': 'staff.manage', 'staff.shift': 'shifts.own', 'table.save': 'tables.manage', 'table.newQr': 'tables.manage', 'plan.save': 'tables.manage', 'branch.save': 'branches.manage', 'refund.ask': 'refunds.request', 'refund.decide': 'refunds.approve', 'refund.done': 'refunds.approve',
}

function resolve(w: World, given: Line, now: number, guests: Session['guests'] = []): OrderLine {
  const p = need(product(w, given.pick.productId)), other = product(w, given.pick.other)
  const { sauce, ...rest } = given.pick, l: Line = { ...given, pick: sauce && ownSauce(p, given.pick) ? { ...rest, sauce } : rest }
  const missing = lineAvailable(w, l.pick)[0]
  if (missing) stop('ITEM_UNAVAILABLE', { item: missing[0], itemAr: missing[1], lineId: l.id })
  const unit = priceOf(w, l.pick), h = halalFor(p, l.pick, other)
  const guest = guests.find((g) => g.id === l.guestId)
  return {
    ...l, name: p.name, variantName: p.variants.length > 1 ? (p.variants.find((v) => v.code === l.pick.size)?.name ?? ['', '']) : ['', ''], labels: lineLabels(w, l.pick),
    removed: l.pick.removed.map((k): Text => { const i = ingredient(k); return [i.name, i.nameAr] }), unitMinor: unit, totalMinor: unit * l.qty, stage: 'QUEUED', stageAt: now,
    ...(guest ? { guestName: guest.name } : {}), allergens: allergensFor(p, l.pick, other), halal: h.status === 'HALAL', haram: h.status === 'HALAL' ? [] : h.because,
  }
}
function makeOrder(w: World, now: number, o: Pick2<Order, 'id' | 'fulfilment' | 'source' | 'contact'> & Partial<Order>, lines: Line[], extra: { tipMinor?: number; code?: string } = {}, guests?: Session['guests']): Order {
  if (!lines.length) stop('CART_EMPTY')
  const quote = quoteLines(w, lines, { fulfilment: o.fulfilment, ...extra })
  const eta = w.settings.prepMin + (o.fulfilment === 'DELIVERY' ? 12 : 0)
  const order: Order = {
    number: w.seq++, status: 'PENDING', lines: lines.map((l) => resolve(w, l, now, guests)), quote, payment: { method: 'CASH_ON_PICKUP', status: 'UNPAID' },
    createdAt: now, dueAt: o.scheduledFor ?? now + w.settings.prepMin * 60_000, etaMin: eta, stageStartedAt: now, stageExpectedSec: (seconds.PENDING ?? 20) / w.demo.speed, history: [{ status: 'PENDING', at: now, by: o.contact.name }], auto: false,
    ...(o.fulfilment === 'DELIVERY' ? { delivery: { status: 'UNASSIGNED', code: String(1000 + ((w.seq * 7919) % 9000)) } } : {}), ...o,
  }
  w.orders.unshift(order)
  return order
}
type Pick2<T, K extends keyof T> = { [P in K]: T[P] }

function takePayment(w: World, now: number, by: string, p: Partial<Payment> & { label: string; method: Payment['method']; amountMinor: number }) {
  w.payments.unshift({ id: newId(), at: now, status: 'CAPTURED', tipMinor: 0, by, refundedMinor: 0, ...p })
}
function settleOrders(w: World, s: Session) {
  const bill = billOf(w, s.id)
  if (bill.remainingMinor > 0) return
  for (const o of sessionOrders(w, s.id)) o.payment.status = 'CAPTURED'
}
function payShare(w: World, s: Session, sh: Share, now: number, by: string, cash?: Partial<Payment>) {
  if (sh.status === 'PAID') stop('ALREADY_PAID')
  sh.status = 'PAID'
  const table = w.tables.find((t) => t.id === s.tableId)
  takePayment(w, now, by, { sessionId: s.id, shareId: sh.id, label: `Table ${table?.number ?? ''} · ${sh.label}`, method: sh.method, amountMinor: sh.amountMinor, tipMinor: sh.tipMinor, ...cash })
  w.calls.forEach((c) => { if (c.shareId === sh.id) c.done = true })
  settleOrders(w, s)
}
function makeShare(w: World, s: Session, a: { guestId: string; shareId: string; mode: Share['mode']; items?: { lineId: string; splitWith: number }[]; people?: number; amountMinor?: number; method: Share['method']; tipMinor: number }, now: number): Share {
  // A guest changing their mind replaces their own unpaid share; others expire after 10 minutes (BR-45).
  s.shares = s.shares.filter((x) => x.status === 'PAID' || (x.guestId !== a.guestId && now - x.at < 10 * 60_000))
  // A call for a part that is gone would send the waiter to money nobody owes.
  w.calls = w.calls.filter((c) => c.done || c.sessionId !== s.id || !c.shareId || s.shares.some((x) => x.id === c.shareId))
  const bill = billOf(w, s.id)
  const free = bill.items.map((i) => ({ lineId: i.lineId, left: i.dueMinor - i.coveredMinor }))
  const open = free.reduce((x, f) => x + f.left, 0)
  if (open <= 0) stop('NOTHING_LEFT_TO_PAY')
  const fill = (amount: number) => { let rest = amount; return free.flatMap((f) => { const m = Math.min(rest, f.left); rest -= m; return m > 0 ? [{ lineId: f.lineId, minor: m }] : [] }) }
  let items: Share['items']
  if (a.mode === 'BY_ITEM') {
    items = (a.items ?? []).filter((x, i, l) => l.findIndex((y) => y.lineId === x.lineId) === i).map(({ lineId, splitWith }) => {
      const it = need(bill.items.find((x) => x.lineId === lineId)), left = it.dueMinor - it.coveredMinor
      if (left <= 0) stop('ITEM_ALREADY_CLAIMED', { name: it.name[0] })
      const taken = s.shares.filter((x) => x.items.some((y) => y.lineId === lineId)).length
      const part = splitWith > 1 ? (splitEqually(it.dueMinor, splitWith)[taken] ?? left) : left
      return { lineId, minor: Math.min(part, left) }
    })
  } else if (a.mode === 'EQUAL') {
    const n = Math.max(2, a.people ?? s.guests.length), taken = s.shares.filter((x) => x.mode === 'EQUAL').length
    items = fill(taken >= n - 1 ? open : Math.min(open, splitEqually(bill.dueMinor, n)[taken] ?? open))
  } else if (a.mode === 'AMOUNT') items = fill(Math.min(open, Math.max(0, a.amountMinor ?? 0)))
  else items = fill(open)
  const amount = items.reduce((x, i) => x + i.minor, 0)
  if (amount <= 0) stop('NOTHING_LEFT_TO_PAY')
  const share: Share = { id: a.shareId, guestId: a.guestId, label: s.guests.find((g) => g.id === a.guestId)?.name ?? 'Table', mode: a.mode, status: 'LOCKED', method: a.method, amountMinor: amount, tipMinor: a.tipMinor, items, at: now }
  s.shares.push(share)
  return share
}
const openDrawer = (w: World, staffId: string) => w.drawers.find((d) => d.staffId === staffId && !d.closedAt)
/** Cash that goes back to a guest leaves a real drawer, or the count at closing is short. */
const cashOut = (d: Drawer, p: Payment, minor: number, now: number) => d.moves.push({ at: now, kind: 'OUT', cash: { USD: minor, LBP: 0 }, note: `Refund · ${p.label}` })
/** Dishes still on the kitchen screen leave it with the guests. Going through every status keeps the order rules true. */
const dineIn: OrderStatus[] = ['CONFIRMED', 'PREPARING', 'READY', 'DELIVERED']
/** What the staff take off by hand comes off the total, and the bill shows it on its own line. */
const less = (q: Order['quote'], minor: number): Order['quote'] => ({ ...q, totalMinor: Math.max(0, q.totalMinor - minor) })
function closeSession(w: World, s: Session, now: number, by: string) {
  s.status = 'CLOSED'; s.closedAt = now
  const t = w.tables.find((x) => x.id === s.tableId)
  if (t) delete t.sessionId
  w.calls.forEach((c) => { if (c.sessionId === s.id) c.done = true })
  const paid = s.shares.some((x) => x.status === 'PAID')
  for (const o of sessionOrders(w, s.id)) {
    // A round nobody approved and nobody paid is dropped. Anything else counts as served, so the bill and the receipt stay the same.
    if (o.status === 'PENDING' && !paid) move(w, o, 'CANCELLED', now, by, 'Table closed')
    else for (const to of dineIn.slice(dineIn.indexOf(o.status) + 1)) move(w, o, to, now, by)
  }
}
/** Money that comes in after the order was stopped goes straight back (edge-cases.md). */
const ended = (o: Order) => o.status === 'CANCELLED' || o.status === 'REJECTED'
/** A cancelled order that was paid in cash: out of the drawer that took it, or a line for the manager when that one is already counted. */
function cashBack(w: World, o: Order, p: Payment, now: number) {
  const left = p.amountMinor + p.tipMinor - p.refundedMinor, d = w.drawers.find((x) => !x.closedAt && x.moves.some((m) => m.kind === 'SALE' && m.note === `Order ${o.number}`))
  if (!p.method.startsWith('CASH') || left <= 0) return
  if (d) cashOut(d, p, left, now)
  else w.audit.unshift({ id: newId(), at: now, by: 'Habibizza', what: 'Cash to give back by hand', detail: `Order ${o.number}: ${left / 100} USD`, branch: w.branch })
}
function finishRefund(w: World, o: Order, now: number) { if (o.payment.status === 'CAPTURED') { o.payment.status = 'REFUNDED'; w.payments.filter((x) => x.orderId === o.id).forEach((p) => { cashBack(w, o, p, now); p.refundedMinor = p.amountMinor + p.tipMinor; p.status = 'REFUNDED' }); move(w, o, 'REFUNDED', now, 'Habibizza') } }

/** One step of the automatic kitchen, for looking at the phone app without anyone in the kitchen. */
function tick(w: World, now: number) {
  let changed = false
  for (const o of w.orders) {
    if (o.status === 'PENDING' && !o.auto && o.source === 'APP' && now - o.createdAt > w.settings.autoRejectMin * 60_000) { move(w, o, 'REJECTED', now, 'Habibizza', 'No answer in time'); finishRefund(w, o, now); changed = true; continue }
    // Fifteen minutes to try the payment again (order-lifecycle.md).
    if (o.status === 'PAYMENT_FAILED' && now - (o.history.at(-1)?.at ?? o.createdAt) > 15 * 60_000) { move(w, o, 'CANCELLED', now, 'Habibizza', 'Not paid in time'); changed = true; continue }
    if (!o.auto || w.demo.kitchen !== 'AUTO' || (o.scheduledFor && o.scheduledFor > now + 20 * 60_000)) continue
    const wait = o.stageExpectedSec * 1000 * (w.demo.late && slowest(o) === 'OVEN' && o.status === 'PREPARING' ? 3 : 1)
    if (now - o.stageStartedAt < wait) continue
    const all = (stage: Stage) => { const before = slowest(o); live(o).forEach((l) => { if (rank(l.stage) < rank(stage)) { l.stage = baked(w, l) ? stage : 'READY'; l.stageAt = now } }); rollUp(w, o, now, 'Kitchen', before) }
    if (o.status === 'PENDING') {
      if (o.payment.status === 'PENDING') continue
      if (w.demo.rejectNext) { move(w, o, 'REJECTED', now, 'Kitchen', 'The oven needs a break'); w.demo.rejectNext = false; finishRefund(w, o, now) } else move(w, o, 'CONFIRMED', now, 'Kitchen')
    } else if (o.status === 'CONFIRMED') all('OVEN')
    else if (o.status === 'PREPARING') all(STAGES[rank(slowest(o)) + 1] ?? 'READY')
    else if (o.status === 'READY' && o.fulfilment === 'DELIVERY') { move(w, o, 'OUT_FOR_DELIVERY', now, people.rider.name); if (o.delivery) { o.delivery.status = 'PICKED_UP'; o.delivery.riderId = people.rider.id } }
    else if (o.status === 'OUT_FOR_DELIVERY') { move(w, o, 'DELIVERED', now, people.rider.name); if (o.delivery) o.delivery.status = 'DELIVERED'; cashOnDelivery(w, o, now, people.rider.name) }
    else continue
    changed = true
  }
  return changed
}
function cashOnDelivery(w: World, o: Order, now: number, by: string) {
  if (o.payment.status === 'CAPTURED' || o.payment.method === 'WHISH') return
  o.payment.status = 'CAPTURED'
  takePayment(w, now, by, { orderId: o.id, label: `Order ${o.number}`, method: o.payment.method, amountMinor: o.quote.totalMinor - o.quote.tipMinor, tipMinor: o.quote.tipMinor })
}

function apply(w: World, a: Action, now: number): void {
  const me = 'by' in a ? w.staff.find((s) => s.id === a.by) : undefined
  if ('by' in a) {
    if (a.type === 'line.stage') { if (!can(w, a.by, 'kitchen.progress') && !(a.stage === 'SERVED' && can(w, a.by, 'tables.serve'))) stop('FORBIDDEN') }
    else if (![permissionFor[a.type] ?? 'none'].flat().some((p) => can(w, a.by, p))) stop('FORBIDDEN')
  }
  const by = me?.name ?? 'Guest'
  const audit = (what: string, detail: string) => w.audit.unshift({ id: newId(), at: now, by, what, detail, branch: w.branch })
  const order = (id: string) => need(w.orders.find((o) => o.id === id))
  const session = (id: string) => { const s = need(w.sessions[id]); if (s.status === 'CLOSED') stop('SESSION_CLOSED'); return s }
  const go = (o: Order, to: OrderStatus, reason?: string) => { const e = move(w, o, to, now, by, reason); if (e) stop(e) }

  switch (a.type) {
    case 'order.place': {
      if (w.orders.some((o) => o.id === a.id)) return // same key twice: one order (AC-09)
      if (!isOpen(w, now) && !a.scheduledFor) stop('BRANCH_CLOSED')
      if (a.fulfilment === 'DELIVERY') { const at = pointOf(a.address); if (at ? !inDeliveryArea(w.settings, at) : !a.address?.inZone) stop('OUT_OF_ZONE'); const sub = quoteLines(w, a.lines, { fulfilment: 'DELIVERY' }).subtotalMinor; if (sub < w.settings.minOrderMinor) stop('BELOW_MINIMUM', { missing: w.settings.minOrderMinor - sub }) }
      if (a.lines.length) a.lines.forEach((l) => resolve(w, l, now))
      const quote = quoteLines(w, a.lines, { fulfilment: a.fulfilment, tipMinor: a.tipMinor, code: a.code })
      if (a.code && !bestPromo(w, quote.subtotalMinor, a.code).codeOk) stop('COUPON_INVALID')
      if (quote.totalMinor !== a.expectedTotalMinor) stop('PRICE_CHANGED', { old: a.expectedTotalMinor, new: quote.totalMinor })
      const online = a.method === 'WHISH' || a.method === 'WHISH_QR'
      makeOrder(w, now, { id: a.id, fulfilment: a.fulfilment, source: 'APP', contact: a.contact, address: a.address, note: a.note, scheduledFor: a.scheduledFor, payment: { method: a.method, status: online ? 'PENDING' : 'UNPAID' }, auto: w.demo.kitchen === 'AUTO' }, a.lines, { tipMinor: a.tipMinor, code: a.code })
      const used = a.code && w.promos.find((p) => p.code?.toLowerCase() === a.code?.toLowerCase())
      if (used) used.used = (used.used ?? 0) + 1
      return
    }
    case 'order.pay': {
      const o = order(a.id)
      if (o.payment.status === 'CAPTURED') return // same callback twice changes nothing (AC-08)
      if (a.result === 'FAILED') { o.payment.status = 'FAILED'; go(o, 'PAYMENT_FAILED'); return }
      if (o.status === 'PAYMENT_FAILED') go(o, 'PENDING')
      o.payment.status = 'CAPTURED'
      picture(w, o, now, seconds.PENDING ?? 20)
      takePayment(w, now, o.contact.name, { orderId: o.id, label: `Order ${o.number}`, method: o.payment.method, amountMinor: o.quote.totalMinor - o.quote.tipMinor, tipMinor: o.quote.tipMinor })
      if (ended(o)) finishRefund(w, o, now)
      return
    }
    case 'order.payWith': { const o = order(a.id); if (o.status === 'PAYMENT_FAILED') go(o, 'PENDING'); if (o.payment.status === 'CAPTURED') stop('ALREADY_PAID'); o.payment = { method: a.method, status: a.method.startsWith('WHISH') ? 'PENDING' : 'UNPAID' }; return }
    case 'order.cancel': {
      const o = order(a.id)
      if (!['PENDING', 'CONFIRMED'].includes(o.status) || live(o).some((l) => rank(l.stage) > 0)) stop('ORDER_NOT_CANCELLABLE')
      go(o, 'CANCELLED'); finishRefund(w, o, now); return
    }
    case 'order.tip': { const o = order(a.id); o.quote.tipMinor += a.tipMinor; o.quote.totalMinor += a.tipMinor; takePayment(w, now, o.contact.name, { orderId: o.id, label: `Tip · order ${o.number}`, method: 'WHISH', amountMinor: 0, tipMinor: a.tipMinor }); return }
    case 'order.rate': { const o = order(a.id); if (o.status !== 'DELIVERED') stop('ORDER_STATE_INVALID'); o.rating = { stars: a.stars, ...(a.comment ? { comment: a.comment } : {}) }; return }

    case 'table.join': {
      const at = need(sessionOf(w, a.token), 'TABLE_INACTIVE')
      let s = at.session
      if (s?.guests.some((g) => g.id === a.guestId)) return
      if (!s) {
        s = { id: newId(), tableId: at.table.id, status: 'OPEN', code: String(1000 + (hashCode(a.guestId + now) % 9000)), approved: !w.settings.approveFirstRound, guests: [], basket: [], basketVersion: 1, rounds: 0, shares: [], openedAt: now }
        w.sessions[s.id] = s; at.table.sessionId = s.id
      } else if (!a.code) stop('JOIN_CODE_REQUIRED')
      else if (a.code !== s.code) stop('JOIN_CODE_INVALID')
      addGuest(s, a.guestId, a.name)
      return
    }
    case 'basket.add': { const s = session(a.sessionId); lineAvailable(w, a.line.pick).slice(0, 1).forEach((m) => stop('ITEM_UNAVAILABLE', { item: m[0], itemAr: m[1] })); s.basket.push(a.line); s.basketVersion++; return }
    case 'basket.set': { const s = session(a.sessionId), l = need(s.basket.find((x) => x.id === a.lineId)); if (l.guestId !== a.guestId) stop('FORBIDDEN'); if (a.qty <= 0) s.basket = s.basket.filter((x) => x !== l); else l.qty = Math.min(20, a.qty); s.basketVersion++; return }
    case 'basket.edit': { const s = session(a.sessionId), i = s.basket.findIndex((x) => x.id === a.line.id); if (i < 0) stop('NOT_FOUND'); if (s.basket[i]?.guestId !== a.guestId) stop('FORBIDDEN'); s.basket[i] = a.line; s.basketVersion++; return }
    case 'round.send': {
      const s = session(a.sessionId)
      if (!isOpen(w, now)) stop('BRANCH_CLOSED')
      if (a.basketVersion !== s.basketVersion) stop('CART_VERSION_CONFLICT')
      const t = need(w.tables.find((x) => x.id === s.tableId)), g = s.guests.find((x) => x.id === a.guestId)
      const o = makeOrder(w, now, { id: newId(), fulfilment: 'DINE_IN', source: 'QR_TABLE', contact: { name: g?.name ?? 'Guest', phone: '' }, sessionId: s.id, tableNumber: t.number, round: s.rounds + 1, payment: { method: 'CASH_AT_TABLE', status: 'UNPAID' } }, s.basket, {}, s.guests)
      s.rounds++; s.basket = []; s.basketVersion++
      if (s.approved) move(w, o, 'CONFIRMED', now, 'Habibizza')
      return
    }
    case 'call.add': { const s = session(a.sessionId), t = need(w.tables.find((x) => x.id === s.tableId)); if (w.calls.some((c) => !c.done && c.sessionId === s.id && c.kind === a.kind && c.shareId === a.shareId)) return; w.calls.push({ id: newId(), sessionId: s.id, tableNumber: t.number, guestName: s.guests.find((g) => g.id === a.guestId)?.name ?? '', kind: a.kind, at: now, ...(a.shareId ? { shareId: a.shareId } : {}) }); return }
    case 'share.make': makeShare(w, session(a.sessionId), a, now); return
    case 'share.paid': { const s = session(a.sessionId); const sh = need(s.shares.find((x) => x.id === a.shareId)); payShare(w, s, sh, now, sh.label); return }
    case 'share.drop': { const s = session(a.sessionId); if (s.shares.find((x) => x.id === a.shareId)?.status === 'PAID') stop('ALREADY_PAID'); s.shares = s.shares.filter((x) => x.id !== a.shareId); w.calls = w.calls.filter((c) => c.shareId !== a.shareId); return }

    case 'staff.order': {
      const s = a.sessionId ? session(a.sessionId) : undefined, t = s && w.tables.find((x) => x.id === s.tableId)
      const o = makeOrder(w, now, { id: a.id, fulfilment: a.fulfilment, source: s ? 'WAITER' : 'CASHIER', contact: a.contact, address: a.address, payment: { method: a.fulfilment === 'DINE_IN' ? 'CASH_AT_TABLE' : a.fulfilment === 'DELIVERY' ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP', status: 'UNPAID' }, ...(s && t ? { sessionId: s.id, tableNumber: t.number, round: ++s.rounds } : {}) }, a.lines, {}, s?.guests)
      if (s) s.approved = true
      go(o, 'CONFIRMED'); return
    }
    case 'order.accept': { const o = order(a.id); if (o.payment.status === 'PENDING' && o.payment.method.startsWith('WHISH')) stop('ORDER_STATE_INVALID'); go(o, 'CONFIRMED'); o.auto = false; o.etaMin = a.minutes + (o.fulfilment === 'DELIVERY' ? 12 : 0); o.dueAt = now + a.minutes * 60_000; return }
    case 'order.reject': { const o = order(a.id); go(o, 'REJECTED', a.reason); audit('Order rejected', `Order ${o.number}: ${a.reason}`); finishRefund(w, o, now); return }
    case 'order.stop': { const o = order(a.id); go(o, 'CANCELLED', a.reason); audit('Order cancelled', `Order ${o.number}: ${a.reason}`); finishRefund(w, o, now); return }
    case 'order.handover': { const o = order(a.id); if (o.fulfilment === 'PICKUP' && o.payment.status !== 'CAPTURED') stop('BILL_NOT_SETTLED'); go(o, 'DELIVERED'); return }
    case 'order.discount': {
      const o = order(a.orderId), taken = o.sessionId ? w.sessions[o.sessionId]?.shares.flatMap((s) => s.items.filter((i) => o.lines.some((l) => l.id === i.lineId))).reduce((n, i) => n + i.minor, 0) ?? 0 : 0
      if (!(a.amountMinor > 0) || a.amountMinor > o.quote.totalMinor - taken) stop('REFUND_TOO_LARGE')
      o.adjustedMinor = (o.adjustedMinor ?? 0) + a.amountMinor; o.quote = less(o.quote, a.amountMinor)
      audit('Discount given', `${a.amountMinor} minor units, order ${o.number}: ${a.reason}`)
      const party = o.sessionId ? w.sessions[o.sessionId] : undefined
      if (party?.shares.some((x) => x.status === 'PAID')) settleOrders(w, party)
      return
    }
    case 'line.void': {
      const o = order(a.orderId), l = need(o.lines.find((x) => x.id === a.lineId))
      if (o.sessionId && w.sessions[o.sessionId]?.shares.some((s) => s.items.some((i) => i.lineId === l.id))) stop('SHARE_LOCKED')
      if (a.gift) { l.gift = true; l.totalMinor = 0 } else l.voided = true
      o.quote = less(quoteLines(w, live(o).filter((x) => !x.gift), { fulfilment: o.fulfilment, tipMinor: o.quote.tipMinor }), o.adjustedMinor ?? 0)
      audit(a.gift ? 'Dish given' : 'Dish voided', `${l.name[0]}, order ${o.number}: ${a.reason}`)
      if (!live(o).length) go(o, 'CANCELLED', a.reason)
      else rollUp(w, o, now, by, 'SERVED')
      const party = o.sessionId ? w.sessions[o.sessionId] : undefined
      if (party?.shares.some((x) => x.status === 'PAID')) settleOrders(w, party) // the voided dish may have been the last one open
      return
    }
    case 'line.stage': {
      const o = order(a.orderId), l = need(o.lines.find((x) => x.id === a.lineId)), n = nextStages(w, l, now)
      if (!['CONFIRMED', 'PREPARING', 'READY'].includes(o.status) || (a.stage !== n.on && a.stage !== n.back)) stop('ORDER_STATE_INVALID')
      const before = slowest(o); l.stage = a.stage; l.stageAt = now; o.auto = false; rollUp(w, o, now, by, before); return
    }
    case 'stock.set': w.soldOut = a.off ? [...new Set([...w.soldOut, a.key])] : w.soldOut.filter((k) => k !== a.key); audit(a.off ? 'Marked as finished' : 'Back in stock', ingredient(a.key).name); return
    case 'product.stock': w.soldOutProducts = a.off ? [...new Set([...w.soldOutProducts, a.productId])] : w.soldOutProducts.filter((k) => k !== a.productId); audit(a.off ? 'Marked as finished' : 'Back in stock', product(w, a.productId)?.name[0] ?? ''); return
    case 'party.open': { const t = need(w.tables.find((x) => x.id === a.tableId)); if (t.sessionId) stop('TABLE_OCCUPIED'); const s: Session = { id: newId(), tableId: t.id, status: 'OPEN', code: String(1000 + (hashCode(t.id + now) % 9000)), approved: true, guests: [], basket: [], basketVersion: 1, rounds: 0, shares: [], openedAt: now }; w.sessions[s.id] = s; t.sessionId = s.id; addGuest(s, newId(), a.name, true); return }
    case 'party.approve': { const s = session(a.sessionId); s.approved = true; w.orders.filter((o) => o.sessionId === s.id && o.status === 'PENDING').forEach((o) => go(o, 'CONFIRMED')); return }
    case 'party.move': { const s = session(a.sessionId), to = need(w.tables.find((t) => t.id === a.tableId)); if (to.sessionId) stop('TABLE_OCCUPIED'); const from = w.tables.find((t) => t.id === s.tableId); if (from) delete from.sessionId; to.sessionId = s.id; s.tableId = to.id; w.orders.forEach((o) => { if (o.sessionId === s.id) o.tableNumber = to.number }); w.calls.forEach((c) => { if (c.sessionId === s.id) c.tableNumber = to.number }); audit('Table moved', `${from?.number ?? ''} to ${to.number}`); return }
    case 'party.close': { const s = session(a.sessionId), left = billOf(w, s.id).remainingMinor; if (left > 0) { if (!a.reason || !can(w, a.by, 'orders.adjust')) stop('BILL_NOT_SETTLED', { left }); audit('Bill written off', `${left} minor units: ${a.reason}`) } closeSession(w, s, now, by); return }
    case 'guest.add': addGuest(session(a.sessionId), newId(), a.name, true); return
    case 'call.done': need(w.calls.find((c) => c.id === a.id)).done = true; return

    case 'cash.take': {
      const d = need(openDrawer(w, a.by), 'NO_OPEN_SHIFT'), rate = w.settings.rate
      const s = a.sessionId ? session(a.sessionId) : undefined
      // A part that was named but is gone is refused. Taking the whole rest instead would mark dishes of others as paid.
      const share = s && (a.shareId ? need(s.shares.find((x) => x.id === a.shareId)) : makeShare(w, s, { guestId: s.guests[0]?.id ?? '', shareId: newId(), mode: 'FULL', method: 'CASH_AT_TABLE', tipMinor: 0 }, now))
      const o = a.orderId ? order(a.orderId) : undefined
      if (o?.payment.status === 'CAPTURED') stop('ALREADY_PAID')
      if (o && (ended(o) || o.status === 'REFUNDED')) stop('ORDER_STATE_INVALID')
      const due = share ? share.amountMinor + share.tipMinor : need(o).quote.totalMinor
      const given = a.tendered.USD + lbpToUsd(a.tendered.LBP, rate)
      // LBP notes stop at 1,000, so up to half a note short still counts as exact.
      if (given + Math.ceil(50_000 / rate) < due) stop('AMOUNT_TOO_LOW', { missing: due - given })
      const over = Math.max(0, given - due), usd = a.changeIn === 'USD' ? Math.floor(over / 100) * 100 : 0
      const change: Cash = { USD: usd, LBP: toLbp(over - usd, rate) }
      d.moves.push({ at: now, kind: 'SALE', cash: { USD: a.tendered.USD - change.USD, LBP: a.tendered.LBP - change.LBP }, note: share ? `Table · ${share.label}` : `Order ${o?.number ?? ''}` })
      const money = { tendered: a.tendered, change, rate }
      if (s && share) { share.method = 'CASH_AT_TABLE'; payShare(w, s, share, now, by, money) }
      else if (o) { o.payment = { method: o.payment.method.startsWith('WHISH') ? 'CASH_ON_PICKUP' : o.payment.method, status: 'CAPTURED' }; takePayment(w, now, by, { orderId: o.id, label: `Order ${o.number}`, method: o.payment.method, amountMinor: due - o.quote.tipMinor, tipMinor: o.quote.tipMinor, ...money }) }
      return
    }
    case 'qr.confirm': {
      if (a.sessionId) { const s = session(a.sessionId); payShare(w, s, need(s.shares.find((x) => x.id === a.shareId)), now, by) }
      else { const o = order(a.orderId ?? ''); if (o.payment.status === 'CAPTURED') stop('ALREADY_PAID'); o.payment.status = 'CAPTURED'; picture(w, o, now, seconds.PENDING ?? 20); takePayment(w, now, by, { orderId: o.id, label: `Order ${o.number}`, method: 'WHISH_QR', amountMinor: o.quote.totalMinor - o.quote.tipMinor, tipMinor: o.quote.tipMinor }); if (ended(o)) finishRefund(w, o, now) }
      audit('Whish QR payment confirmed', a.orderId ? `Order ${order(a.orderId).number}` : 'Table'); return
    }
    case 'drawer.open': if (openDrawer(w, a.by)) stop('SHIFT_ALREADY_OPEN'); w.drawers.unshift({ id: newId(), staffId: a.by, openedAt: now, float: a.float, moves: [] }); return
    case 'drawer.move': need(openDrawer(w, a.by), 'NO_OPEN_SHIFT').moves.push({ at: now, kind: a.kind, cash: a.cash, note: a.note }); audit(a.kind === 'IN' ? 'Cash in' : 'Cash out', a.note); return
    case 'drawer.close': { const d = need(openDrawer(w, a.by), 'NO_OPEN_SHIFT'); d.closedAt = now; d.counted = a.counted; audit('Drawer closed', `Expected ${drawerExpected(d).USD / 100} USD, counted ${a.counted.USD / 100} USD`); return }

    // Somebody went home without counting. Nobody does this with the own drawer.
    case 'drawer.closeFor': { const d = need(w.drawers.find((x) => x.id === a.id)); if (d.staffId === a.by) stop('SAME_PERSON'); if (d.closedAt) stop('NO_OPEN_SHIFT'); if (!a.reason.trim()) stop('VALIDATION_FAILED'); d.closedAt = now; d.counted = a.counted; audit('Drawer closed for somebody else', a.reason); return }
    case 'delivery.assign': { const o = order(a.orderId); if (!o.delivery) return stop('NOT_FOUND'); o.delivery.riderId = a.riderId; o.delivery.status = 'ASSIGNED'; o.auto = false; return }
    case 'delivery.step': {
      const o = order(a.orderId), d = need(o.delivery)
      if (d.riderId !== a.by && !can(w, a.by, 'deliveries.assign')) stop('NOT_FOUND')
      if (a.step === 'PICKED_UP') go(o, 'OUT_FOR_DELIVERY')
      if (a.step === 'DELIVERED') { if (a.code !== d.code) stop('HANDOVER_CODE_INVALID'); go(o, 'DELIVERED'); cashOnDelivery(w, o, now, by) }
      if (a.step === 'FAILED') { go(o, 'CANCELLED', a.reason ?? 'Customer not found'); finishRefund(w, o, now) }
      d.status = a.step; return
    }

    case 'product.save': {
      const old = product(w, a.product.id)
      const price = (p?: Product) => JSON.stringify(p?.variants.map((v) => v.priceMinor))
      if (price(old) !== price(a.product) && !can(w, a.by, 'menu.price')) { if (old) stop('FORBIDDEN'); w.hidden.push(a.product.id) } // UC-09: saved hidden until a manager sets the price
      w.products = old ? w.products.map((p) => (p.id === a.product.id ? a.product : p)) : [...w.products, a.product]
      audit(old ? 'Menu edited' : 'Pizza added', a.product.name[0]); return
    }
    case 'product.show': w.hidden = a.on ? w.hidden.filter((x) => x !== a.productId) : [...new Set([...w.hidden, a.productId])]; audit(a.on ? 'Shown on the menu' : 'Hidden from the menu', product(w, a.productId)?.name[0] ?? ''); return
    case 'catalogue.import': for (const n of a.names) { const p = fromCatalogue(n); if (!w.products.some((x) => x.id === p.id || x.name[0] === p.name[0])) { w.products.push(p); w.hidden.push(p.id) } } audit('Catalogue import', `${a.names.length} pizzas, switched off`); return
    case 'promo.save': w.promos = w.promos.some((p) => p.id === a.promo.id) ? w.promos.map((p) => (p.id === a.promo.id ? a.promo : p)) : [...w.promos, a.promo]; audit('Promotion saved', a.promo.name); return
    case 'settings.save': if (!maySetAll(w, a.by) && Object.keys(a.patch).some((k) => !(ownSettings as readonly string[]).includes(k))) stop('FORBIDDEN'); Object.assign(w.settings, a.patch); audit('Settings changed', Object.entries(a.patch).map(([k, v]) => `${k}: ${String(v)}`).join(', ')); return
    case 'look.draft': w.look.draft = a.look; return
    case 'look.publish': {
      const bad = unreadable(w.look.draft.tokens)[0]
      if (bad) stop('CONTRAST_TOO_LOW', { text: bad.front, on: bad.back, ratio: bad.ratio, needed: bad.needed, theme: bad.theme })
      w.look.past.unshift({ at: now, by, look: w.look.live }); w.look.live = structuredCopy(w.look.draft); audit('Look published', ''); return
    }
    case 'look.back': { const p = need(w.look.past.shift()); w.look.live = p.look; w.look.draft = structuredCopy(p.look); audit('Look taken back', ''); return }

    case 'role.save': {
      const mine = permissionsOf(w, a.by, now), old = w.roles.find((r) => r.id === a.role.id)
      if (a.role.permissions.some((p) => !mine.has(p) && !old?.permissions.includes(p))) stop('PRIVILEGE_ESCALATION')
      if (old?.key === 'owner' && !isOwner(w, w.staff.find((s) => s.id === a.by))) stop('FORBIDDEN')
      if ((old?.key === 'owner') !== (a.role.key === 'owner') || (old?.key === 'owner' && permissionList.some((p) => !a.role.permissions.includes(p.key)))) stop('LAST_OWNER')
      w.roles = old ? w.roles.map((r) => (r.id === a.role.id ? a.role : r)) : [...w.roles, a.role]
      audit('Role saved', a.role.name); return
    }
    case 'role.delete': { const r = need(w.roles.find((x) => x.id === a.id)); if (r.key === 'owner') stop('LAST_OWNER'); if (w.staff.some((s) => s.roleIds.includes(a.id))) stop('ROLE_IN_USE'); w.roles = w.roles.filter((x) => x.id !== a.id); audit('Role deleted', r.name); return }
    case 'staff.save': {
      const old = w.staff.find((s) => s.id === a.staff.id), mine = permissionsOf(w, a.by, now), access = (s?: Staff) => JSON.stringify([s?.roleIds, s?.overrides])
      // Someone from Tripoli cannot change a person from Beirut, and cannot send anybody there.
      const reach = me?.branches ?? [], inside = (s: Staff) => !!s.branches?.length && s.branches.every((b) => reach.includes(b))
      if (reach.length && !isOwner(w, me) && !((!old || inside(old)) && inside(a.staff))) stop('FORBIDDEN')
      if (isOwner(w, old) && a.by !== a.staff.id) stop('FORBIDDEN') // not the access, and not the email the sign-in code goes to
      if (old && access(old) !== access(a.staff) && !can(w, a.by, 'roles.manage')) stop('FORBIDDEN')
      if (a.staff.overrides.some((o) => o.effect === 'ALLOW' && !mine.has(o.permission))) stop('PRIVILEGE_ESCALATION')
      if (w.roles.some((r) => a.staff.roleIds.includes(r.id) && !old?.roleIds.includes(r.id) && r.permissions.some((p) => !mine.has(p)))) stop('PRIVILEGE_ESCALATION')
      // There is one owner. The owner cannot lose it by a wrong tap, and cannot hand it to a second person here.
      if (isOwner(w, old) ? access(old) !== access(a.staff) || a.staff.status !== 'ACTIVE' : isOwner(w, a.staff)) stop('LAST_OWNER')
      w.staff = old ? w.staff.map((s) => (s.id === a.staff.id ? a.staff : s)) : [...w.staff, a.staff]; audit(old ? 'Person changed' : 'Person added', a.staff.name); return
    }
    case 'branch.save': {
      if (me?.branches?.length && !isOwner(w, me)) stop('FORBIDDEN')
      const old = branchOf(w, a.branch.id), name = a.branch.name.map((x) => x.trim()) as unknown as Branch['name'], same = (b: Branch) => b.id !== a.branch.id && b.name.some((x) => name.some((y) => y.toLowerCase() === x.toLowerCase()))
      if (!name[0] || !name[1] || w.branches.some(same)) stop('VALIDATION_FAILED', { wrong: 'NAME' })
      const next = { ...a.branch, name }, list = old ? w.branches.map((b) => (b.id === next.id ? next : b)) : [...w.branches, next]
      if (!list.some((b) => b.active)) stop('VALIDATION_FAILED', { wrong: 'LAST_BRANCH' })
      if (!old) w.parts[next.id] = newPart(w, next.id, starterPlan(next.id), { addressEn: name[0], addressAr: name[1], paused: next.active })
      w.branches = list; audit(old ? 'Branch changed' : 'Branch added', next.name[0]); return
    }
    case 'staff.shift': need(me).onShift = a.on; return
    case 'table.save': renumber(w, a.table); w.plan.version++; w.tables = w.tables.some((t) => t.id === a.table.id) ? w.tables.map((t) => (t.id === a.table.id ? a.table : t)) : [...w.tables, a.table]; audit('Table saved', a.table.number); return
    case 'table.newQr': { const t = need(w.tables.find((x) => x.id === a.tableId)); t.token = freshToken(t.number); audit('QR code replaced', `Table ${t.number}`); return }
    case 'plan.save': {
      if (a.version !== w.plan.version) stop('VERSION_CONFLICT')
      const wrong = planProblem(a.floors, a.tables)
      if (wrong) stop('VALIDATION_FAILED', { wrong })
      const gone = w.tables.filter((t) => !a.tables.some((x) => x.id === t.id)), busy = gone.find((t) => t.sessionId)
      if (busy) stop('TABLE_OCCUPIED', { table: busy.number })
      w.tables = a.tables.map(({ id, number: typed, seats }): Table => { const number = typed.trim(), old = w.tables.find((t) => t.id === id); renumber(w, { id, number }); return old ? { ...old, number, seats } : { id, number, seats, token: freshToken(number) } })
      w.plan = { version: w.plan.version + 1, floors: structuredCopy(a.floors) }
      audit('Floor plan saved', [`${a.floors.length} floors, ${a.tables.length} tables`, ...(gone.length ? [`taken away: ${gone.map((t) => t.number).join(', ')}`] : [])].join('; ')); return
    }

    case 'refund.ask': {
      const p = need(w.payments.find((x) => x.id === a.paymentId)), waiting = w.refunds.filter((r) => r.paymentId === p.id && r.status === 'REQUESTED').reduce((x, r) => x + r.amountMinor, 0)
      const max = p.amountMinor + p.tipMinor - p.refundedMinor - waiting
      if (a.amountMinor > max || a.amountMinor <= 0) stop('REFUND_TOO_LARGE', { max })
      w.refunds.unshift({ id: newId(), paymentId: p.id, amountMinor: a.amountMinor, reason: a.reason, status: 'REQUESTED', requestedBy: a.by, at: now }); audit('Refund requested', `${p.label}: ${a.reason}`); return
    }
    case 'refund.decide': {
      const r = need(w.refunds.find((x) => x.id === a.id)); if (r.status !== 'REQUESTED') stop('ORDER_STATE_INVALID'); if (r.requestedBy === a.by) stop('SAME_PERSON')
      const p = w.payments.find((x) => x.id === r.paymentId)
      // The person who asked stands in front of the guest; without an open drawer there, the money comes from the one who says yes.
      if (a.ok && p?.method.startsWith('CASH')) cashOut(need(openDrawer(w, r.requestedBy) ?? openDrawer(w, a.by), 'NO_OPEN_SHIFT'), p, r.amountMinor, now)
      r.status = a.ok ? 'SUCCEEDED' : 'DENIED'; r.decidedBy = a.by
      if (a.ok && p) { p.refundedMinor += r.amountMinor; if (p.refundedMinor >= p.amountMinor + p.tipMinor) p.status = 'REFUNDED' }
      audit(a.ok ? 'Refund approved' : 'Refund denied', [p?.label, a.reason].filter(Boolean).join(': ')); return
    }
    case 'refund.done': return stop('ORDER_STATE_INVALID') // Here all money goes back by itself.
    case 'demo.set': Object.assign(w.demo, a.patch); return
    case 'demo.tick': case 'demo.reset': return
  }
}
/** A table with guests gets a new number: their orders and calls follow, or the kitchen would look for the old one. */
function renumber(w: World, t: { id: string; number: string }) {
  const s = w.tables.find((x) => x.id === t.id)?.sessionId
  if (!s) return
  w.orders.forEach((o) => { if (o.sessionId === s) o.tableNumber = t.number })
  w.calls.forEach((c) => { if (c.sessionId === s) c.tableNumber = t.number })
}
/** Part of a web address, so only plain letters and digits of the number go in. */
const freshToken = (number: string) => ['habibi', number.replace(/[^a-z0-9]+/gi, ''), (hashCode(newId()) % 100000).toString(36)].filter(Boolean).join('-')
const hashCode = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; return h }
function addGuest(s: Session, id: string, name: string, byStaff = false) {
  const clean = name.trim().slice(0, 40) || 'Guest', same = s.guests.filter((g) => g.name === clean || g.name.startsWith(clean + ' ')).length
  s.guests.push({ id, name: same ? `${clean} ${same + 1}` : clean, color: s.guests.length % 8, ...(byStaff ? { byStaff } : {}) })
}

/** An empty branch: its own tables and plan, the rest as in the branch it was made from. */
function newPart(w: World, key: string, plan: Plan, patch: Partial<BranchPart['settings']>): BranchPart {
  const spots = plan.floors.flatMap((f) => f.spots).filter((s) => s.tableId)
  return {
    soldOut: [], soldOutProducts: [], sessions: {}, orders: [], calls: [], drawers: [], payments: [], refunds: [], plan,
    tables: spots.map((s, i): Table => ({ id: s.tableId ?? '', number: String(i + 1), seats: i % 3 === 1 ? 6 : 4, token: `${key}-${i + 1}` })), settings: { ...partOf(w).settings, ...patch },
  }
}

/** Pure: world + action = next world. A refused action changes nothing. */
export function act(world: World, a: Action, now: number): { world: World; result: Result } {
  if (a.type === 'demo.reset') return { world: seedWorld(now), result: { ok: true } }
  const w = structuredCopy(world)
  try {
    if (a.type === 'demo.tick') return tick(w, now) ? { world: w, result: { ok: true } } : { world, result: { ok: true } }
    apply(w, a, now)
    return { world: w, result: { ok: true } }
  } catch (e) {
    if (e instanceof Refuse) return { world, result: { ok: false, code: e.code, ...(e.detail ? { detail: e.detail } : {}) } }
    throw e
  }
}

// ---- the evening the demo starts in ----------------------------------------------
export function seedWorld(now: number): World {
  let w = emptyWorld()
  if (!now) return w
  const min = 60_000
  // Changes its own world directly: copying it for each of these hundreds of steps froze the first visit for more than four seconds.
  const run = (ago: number, a: Action) => { try { apply(w, a, now - ago * min) } catch (e) { throw e instanceof Refuse ? new Error(`Seed ${a.type}: ${e.code}`) : e } }
  const pid = (slug: string) => need(w.products.find((p) => p.slug === slug)).id
  let n = 0
  const line = (slug: string, o: Partial<Pick> & { qty?: number; guestId?: string; note?: string } = {}): Line => {
    const { qty = 1, guestId, note, ...pick } = o
    return { id: uid('seed-line:' + n++), qty, pick: { productId: pid(slug), size: product(w, pid(slug))?.variants.length === 1 ? 'ONE' : 'M', choices: [], removed: [], ...pick }, ...(guestId ? { guestId } : {}), ...(note ? { note } : {}) }
  }
  const add = (key: string, portion: 'WHOLE' | 'LEFT' | 'RIGHT' = 'WHOLE') => ({ key, portion, intensity: 'NORMAL' as const })
  const home = { id: uid('addr:a'), label: 'Home', line1: 'Cedar Building, 4th floor', area: 'Mar Mikhael', city: 'Beirut', instructions: 'Blue door, the bell is shy', inZone: true, latitude: 33.8987, longitude: 35.5268 }
  const place = (ago: number, key: string, name: string, lines: Line[], o: { pickup?: boolean; cash?: boolean; tip?: number } = {}) => {
    const fulfilment = o.pickup ? 'PICKUP' as const : 'DELIVERY' as const, id = uid('seed-order:' + key), tipMinor = o.tip ?? 0
    run(ago, { type: 'order.place', id, lines, fulfilment, contact: { name, phone: '+961 70 000 00' + (n % 10) }, ...(o.pickup ? {} : { address: home }), method: o.cash ? (o.pickup ? 'CASH_ON_PICKUP' : 'CASH_ON_DELIVERY') : 'WHISH', tipMinor, expectedTotalMinor: quoteLines(w, lines, { fulfilment, tipMinor }).totalMinor })
    if (!o.cash) run(ago, { type: 'order.pay', id, result: 'CAPTURED' })
    return id
  }
  const { cashier, waiter, chef, desk, rider, manager } = people
  const cook = (ago: number, id: string, to: Stage, only?: number) => {
    const o = need(w.orders.find((x) => x.id === id))
    o.lines.forEach((l, i) => { if (only !== undefined && i !== only) return; for (let guard = 0; guard < 6; guard++) { const cur = need(w.orders.find((x) => x.id === id)?.lines[i]); if (rank(cur.stage) >= rank(to)) break; const on = nextStages(w, cur, now).on; if (!on) break; run(ago, { type: 'line.stage', by: chef.id, orderId: id, lineId: l.id, stage: on }) } })
  }
  run(0, { type: 'demo.set', patch: { kitchen: 'STAFF' } })
  run(320, { type: 'drawer.open', by: cashier.id, float: { USD: 10000, LBP: 5_000_000 } })
  run(320, { type: 'drawer.open', by: waiter.id, float: { USD: 5000, LBP: 2_000_000 } })

  // A week of finished orders, so reports have something to say.
  const menu = ['shish-taouk-toum', 'margherita', 'cocktail-manoushe', 'pepperoni', 'lahm-bi-ajin', 'chicken-shawarma', 'funghi', 'sujuk-cheese', 'nutella-strawberry', 'diavola', 'muhammara-cheese']
  const names = ['Karim', 'Yara', 'Elie', 'Rana', 'Hassan', 'Joelle', 'Tarek', 'Mira', 'Georges', 'Lea']
  for (let i = 0; i < 36; i++) {
    const ago = 200 + Math.floor((35 - i) / 5) * 1440 + (i % 5) * 47, pickup = i % 4 === 0
    const lines = [line(menu[(i * 3) % menu.length] ?? 'margherita', { size: i % 3 === 0 ? 'L' : 'M' }), ...(i % 2 ? [line(menu[(i * 5 + 1) % menu.length] ?? 'margherita')] : []), ...(i % 3 === 0 ? [line('mint-lemonade', { qty: 2 })] : [])]
    const id = place(ago, 'old' + i, names[i % names.length] ?? 'Karim', lines, { pickup, tip: i % 5 === 0 ? 200 : 0 })
    run(ago - 2, { type: 'order.accept', by: desk.id, id, minutes: 20 }); cook(ago - 14, id, 'READY')
    if (pickup) run(ago - 20, { type: 'order.handover', by: desk.id, id })
    else { run(ago - 15, { type: 'delivery.assign', by: desk.id, orderId: id, riderId: rider.id }); run(ago - 16, { type: 'delivery.step', by: rider.id, orderId: id, step: 'PICKED_UP' }); run(ago - 28, { type: 'delivery.step', by: rider.id, orderId: id, step: 'DELIVERED', code: need(w.orders.find((x) => x.id === id)?.delivery).code }) }
    if (i % 3 !== 1) run(ago - 60, { type: 'order.rate', id, stars: i % 7 === 0 ? 4 : 5 })
  }

  // Table 7: four friends, bill half paid.
  const g = (k: string) => uid('seed-guest:' + k)
  const join = (ago: number, token: string, id: string, name: string) => run(ago, { type: 'table.join', token, guestId: g(id), name, code: sessionOf(w, token)?.session?.code })
  const send = (ago: number, token: string, who: string) => { const s = need(sessionOf(w, token)?.session); run(ago, { type: 'round.send', sessionId: s.id, guestId: g(who), basketVersion: s.basketVersion }); return need(w.orders[0]).id }
  const put = (ago: number, token: string, l: Line) => run(ago, { type: 'basket.add', sessionId: need(sessionOf(w, token)?.session).id, line: l })
  join(64, 'habibi-7', 'lina', 'Lina'); join(63, 'habibi-7', 'omar', 'Omar'); join(62, 'habibi-7', 'sara', 'Sara'); join(58, 'habibi-7', 'ziad', 'Ziad')
  put(57, 'habibi-7', line('margherita', { guestId: g('lina') })); put(57, 'habibi-7', line('sujuk-cheese', { guestId: g('omar'), choices: [add('jalapeno', 'LEFT')] })); put(56, 'habibi-7', line('muhammara-cheese', { guestId: g('sara'), removed: ['walnuts'], note: 'Nut allergy, please be careful' })); put(56, 'habibi-7', line('fattoush', { guestId: g('ziad') }))
  const t7 = send(55, 'habibi-7', 'lina'); const s7 = need(sessionOf(w, 'habibi-7')?.session).id
  run(54, { type: 'party.approve', by: waiter.id, sessionId: s7 }); cook(40, t7, 'SERVED')
  put(30, 'habibi-7', line('nutella-strawberry', { guestId: g('lina') })); put(30, 'habibi-7', line('mint-lemonade', { guestId: g('omar'), qty: 2 }))
  cook(16, send(29, 'habibi-7', 'omar'), 'SERVED')
  const mine = (who: string) => billOf(w, s7).items.filter((i) => i.guestId === g(who)).map((i) => ({ lineId: i.lineId, splitWith: 1 }))
  run(6, { type: 'share.make', sessionId: s7, guestId: g('omar'), shareId: uid('seed-share:1'), mode: 'BY_ITEM', items: mine('omar'), method: 'WHISH', tipMinor: 100 }); run(6, { type: 'share.paid', sessionId: s7, shareId: uid('seed-share:1') })
  run(4, { type: 'share.make', sessionId: s7, guestId: g('sara'), shareId: uid('seed-share:2'), mode: 'BY_ITEM', items: mine('sara'), method: 'CASH_AT_TABLE', tipMinor: 0 }); run(4, { type: 'call.add', sessionId: s7, guestId: g('sara'), kind: 'CASH', shareId: uid('seed-share:2') })

  // Table 3: just sent the first round, waiting for the waiter.
  join(9, 'habibi-3', 'nadim', 'Nadim'); join(8, 'habibi-3', 'hala', 'Hala')
  put(6, 'habibi-3', line('diavola', { guestId: g('nadim'), size: 'L' })); put(5, 'habibi-3', line('halloumi-mint', { guestId: g('hala'), choices: [add('pine-nuts')] })); send(3, 'habibi-3', 'hala')
  // Table 5: a dish in the oven, and they need water.
  join(26, 'habibi-5', 'rita', 'Rita'); put(24, 'habibi-5', line('funghi', { guestId: g('rita'), other: pid('diavola') })); put(24, 'habibi-5', line('musakhan', { guestId: g('rita') }))
  const t5 = send(22, 'habibi-5', 'rita'); const s5 = need(sessionOf(w, 'habibi-5')?.session).id
  run(21, { type: 'party.approve', by: waiter.id, sessionId: s5 }); cook(2, t5, 'OVEN', 0); run(1, { type: 'call.add', sessionId: s5, guestId: g('rita'), kind: 'WATER' })

  // Table 10 has eaten, paid and gone home.
  join(150, 'habibi-10', 'carla', 'Carla'); put(149, 'habibi-10', line('margherita', { guestId: g('carla') })); put(149, 'habibi-10', line('french-fries', { guestId: g('carla') })); put(149, 'habibi-10', line('cola', { guestId: g('carla'), qty: 2 }))
  const t10 = send(148, 'habibi-10', 'carla'), s10 = need(sessionOf(w, 'habibi-10')?.session).id, all10 = uid('seed-share:3')
  run(147, { type: 'party.approve', by: waiter.id, sessionId: s10 }); cook(130, t10, 'SERVED')
  run(96, { type: 'share.make', sessionId: s10, guestId: g('carla'), shareId: all10, mode: 'FULL', method: 'CASH_AT_TABLE', tipMinor: 0 }); run(95, { type: 'cash.take', by: cashier.id, sessionId: s10, shareId: all10, tendered: { USD: 3000, LBP: 0 }, changeIn: 'USD' }); run(94, { type: 'party.close', by: cashier.id, sessionId: s10 })

  // Online orders in every state.
  const late = place(38, 'now1', 'Karim', [line('lahm-bi-ajin', { qty: 2 }), line('ayran', { qty: 2 })], { cash: true }); run(37, { type: 'order.accept', by: desk.id, id: late, minutes: 20 }); cook(12, late, 'READY'); run(11, { type: 'delivery.assign', by: desk.id, orderId: late, riderId: rider.id }); run(9, { type: 'delivery.step', by: rider.id, orderId: late, step: 'PICKED_UP' })
  const slice = place(24, 'now2', 'Yara', [line('prosciutto-rucola', { size: 'L', removed: ['parmesan'] }), line('vodka-pie')], { tip: 200 }); run(23, { type: 'order.accept', by: desk.id, id: slice, minutes: 25 }); cook(4, slice, 'SLICE', 0); cook(2, slice, 'OVEN', 1)
  const ready = place(31, 'now3', 'Elie', [line('chicken-shawarma'), line('toum-dip', { qty: 2 })], { pickup: true, cash: true }); run(30, { type: 'order.accept', by: desk.id, id: ready, minutes: 20 }); cook(3, ready, 'READY')
  const wait = place(27, 'now4', 'Joelle', [line('quattro-formaggi'), line('pepperoni', { choices: [add('hot-honey')] })]); run(26, { type: 'order.accept', by: desk.id, id: wait, minutes: 20 }); cook(2, wait, 'READY')
  const queued = place(7, 'now5', 'Hassan', [line('bbq-chicken', { size: 'L', crust: 'whole-wheat', removed: ['red-onion'], choices: [add('sweetcorn')] })], { cash: true }); run(6, { type: 'order.accept', by: desk.id, id: queued, minutes: 25 })
  place(4, 'now6', 'Mira', [line('shish-taouk-toum', { size: 'L', choices: [add('pickles')] }), line('margherita', { choices: [add('mushrooms', 'LEFT'), add('beef-pepperoni', 'RIGHT')] })], { tip: 300 })
  place(1, 'now7', 'Tarek', [line('cocktail-manoushe', { qty: 3 })], { pickup: true, cash: true })
  run(2, { type: 'stock.set', by: chef.id, key: 'artichoke', off: true })
  const old = w.payments.find((p) => p.orderId === uid('seed-order:old33'))
  if (old) run(90, { type: 'refund.ask', by: cashier.id, paymentId: old.id, amountMinor: 600, reason: 'Pizza arrived cold' })
  run(300, { type: 'settings.save', by: people.owner.id, patch: { rate: 89500 } })
  run(280, { type: 'product.stock', by: manager.id, productId: pid('ayran'), off: false })
  w.audit.sort((x, y) => y.at - x.at); w.payments.sort((x, y) => y.at - x.at); w.orders.sort((x, y) => y.createdAt - x.createdAt)
  w.demo.kitchen = 'AUTO'
  return withBranches(w, now)
}

/** Two more example branches next to Beirut, each with a small evening of its own. Also for a restaurant that was saved before there were branches: nothing in it changes. */
export function withBranches(main: World, now: number): World {
  let all: World = { ...main, branch: 'beirut', branches: [{ id: 'beirut', name: ['Beirut', 'بيروت'], active: true }], parts: {} }
  const about: { id: string; name: Text; plan: Plan; staff: [key: string, name: string, title: string, role: string][]; patch: Partial<BranchPart['settings']>; orders: number }[] = [
    { id: 'tripoli', name: ['Tripoli', 'طرابلس'], plan: starterPlan('tripoli', 8), orders: 13, patch: { latitude: 34.4356, longitude: 35.8362, deliveryKm: 5, openHour: 0, closeHour: 24, addressEn: 'Example street, Tripoli', addressAr: 'شارع المثال، طرابلس' }, staff: [['omar', 'Omar Merhi', 'Tripoli manager', 'manager'], ['ghida', 'Ghida Hallab', 'Cashier', 'cashier'], ['bilal', 'Bilal Kabbara', 'Chef', 'chef'], ['rana', 'Rana Zock', 'Waiter', 'waiter']] },
    { id: 'jbeil', name: ['Jbeil', 'جبيل'], plan: starterPlan('jbeil', 6, true), orders: 8, patch: { latitude: 34.1208, longitude: 35.6481, deliveryKm: 7, deliveryFeeMinor: 300, openHour: 0, closeHour: 24, addressEn: 'Example street, Jbeil', addressAr: 'شارع المثال، جبيل' }, staff: [['carine', 'Carine Khalil', 'Jbeil manager', 'manager'], ['tony', 'Tony Akl', 'Waiter', 'waiter'], ['maher', 'Maher Sfeir', 'Chef', 'chef']] },
  ]
  for (const b of about) {
    all.branches.push({ id: b.id, name: b.name, active: true })
    all.parts[b.id] = newPart(all, b.id, b.plan, b.patch)
    all.staff = [...all.staff, ...b.staff.filter(([key]) => !all.staff.some((s) => s.id === uid('staff:' + key))).map(([key, name, title, role]) => ({ ...person(key, name, title, role), branches: [b.id] }))]
    const w = structuredCopy(viewOf(all, b.id)), boss = people.owner.id, kitchen = w.demo.kitchen
    try { smallEvening(w, b.id, b.orders, boss, now) } catch (e) { if (!(e instanceof Refuse)) throw e /* the saved restaurant has other rules or no such pizza: this branch starts empty */ }
    w.demo.kitchen = kitchen; w.audit = all.audit
    w.payments.sort((x, y) => y.at - x.at); w.orders.sort((x, y) => y.createdAt - x.createdAt)
    all = putBack(all, w)
  }
  return all
}
function smallEvening(w: World, key: string, many: number, by: string, now: number) {
  if (!now) return
  w.demo.kitchen = 'STAFF'
  const run = (ago: number, a: Action) => apply(w, a, now - ago * 60_000), names = ['Nabil', 'Samar', 'Fadi', 'Lina', 'Walid', 'Dima', 'Rabih'], menu = visibleProducts(w).filter((p) => p.kind === 'PIZZA')
  const line = (i: number, guestId?: string): Line => { const p = need(menu[i % menu.length]); return { id: uid(`${key}-line:${i}${guestId ?? ''}`), qty: 1 + (i % 2), pick: { productId: p.id, size: p.variants.length === 1 ? 'ONE' : 'M', choices: [], removed: [] }, ...(guestId ? { guestId } : {}) } }
  const cook = (ago: number, id: string, to: Stage) => { for (let k = 0; k < (w.orders.find((o) => o.id === id)?.lines.length ?? 0); k++) for (let guard = 0; guard < 6; guard++) { const cur = need(w.orders.find((o) => o.id === id)?.lines[k]), on = nextStages(w, cur, now).on; if (!on || rank(cur.stage) >= rank(to)) break; run(ago, { type: 'line.stage', by, orderId: id, lineId: cur.id, stage: on }) } }
  for (let i = 0; i < many; i++) {
    const last = i >= many - 3, ago = last ? 4 + (many - i) * 6 : 240 + Math.floor((many - i) / 2) * 1440 + i * 13, id = uid(`${key}-order:${i}`), lines = [line(i * 3 + 1), ...(i % 2 ? [line(i * 5 + 2)] : [])]
    run(ago, { type: 'order.place', id, lines, fulfilment: 'PICKUP', contact: { name: names[i % names.length] ?? 'Nabil', phone: '+961 70 000 02' + (i % 10) }, method: 'WHISH', tipMinor: 0, expectedTotalMinor: quoteLines(w, lines, { fulfilment: 'PICKUP', tipMinor: 0 }).totalMinor })
    run(ago, { type: 'order.pay', id, result: 'CAPTURED' })
    if (i === many - 1) continue // one waits for an answer
    run(ago - 1, { type: 'order.accept', by, id, minutes: 20 })
    cook(ago - (last ? 3 : 15), id, last ? 'OVEN' : 'READY')
    if (!last) run(ago - 20, { type: 'order.handover', by, id })
  }
  const t = need(w.tables[1]), g = uid(key + '-guest')
  run(20, { type: 'table.join', token: t.token, guestId: g, name: 'Hiba' })
  const s = () => need(sessionOf(w, t.token)?.session)
  run(18, { type: 'basket.add', sessionId: s().id, line: line(2, g) }); run(17, { type: 'round.send', sessionId: s().id, guestId: g, basketVersion: s().basketVersion }); run(16, { type: 'party.approve', by, sessionId: s().id })
}
