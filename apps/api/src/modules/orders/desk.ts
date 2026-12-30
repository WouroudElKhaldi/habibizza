import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { FulfilmentType, KitchenStage, OrderStatus } from '../../generated/prisma/enums.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { route, type Input, type Request, type Response } from '../../http.ts'
import { Live } from '../../live.ts'
import { clean } from '../../text.ts'
import { me, mustBeIn, oneBranch } from '../access/access.ts'
import { may } from '../access/access.rules.ts'
import { stillMay } from '../access/still.ts'
import { Books } from '../payments/books.ts'
import { Promotions } from '../promotions/promotions.ts'
import { adjustOrder, cancelOrder, type Adjustment } from './adjust.ts'
import { endOrder, nowhere } from './end.ts'
import { inKitchen, lockOrder, moveOrder, showStage, tell } from './move.ts'
import { dishSteps, followDishes, moveDish, type Actor } from './orders.rules.ts'
import { pageAfter, reasonOf } from './orders.ts'
import { dueAt, nameOfDish, nameOfDishAr, parts, shownToStaff } from './view.ts'

const MINUTE = 60_000
/** BR-33: an order for later reaches the kitchen this long before it has to be started. */
const AHEAD = 15
/** Everything else has a route of its own, because it also needs a reason, a time or a refund. */
const byHand: readonly OrderStatus[] = ['PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED']
/** Baked: it has a crust. Of a dish that has left the menu nobody knows it any more, so it takes the long way. */
const dish = { product: { select: { ingredients: { where: { ingredient: { kind: 'crust' } }, take: 1, select: { ingredientId: true } } } }, customizations: { orderBy: { id: 'asc' }, include: { option: { select: { ingredient: { select: { key: true } } } } } }, order: { select: { orderNumber: true, status: true, roundNumber: true, deliveryNote: true, fulfilment: true, createdAt: true, scheduledFor: true, estimatedReadyAt: true, branchId: true, branch: { select: { prepMinutes: true } }, tableSession: { select: { table: { select: { number: true } } } } } } } satisfies Prisma.OrderItemInclude
type Dish = Prisma.OrderItemGetPayload<{ include: typeof dish }>

const step = (i: Dish) => ({ stage: i.kitchenStage, stageChangedAt: i.stageChangedAt, baked: !i.product || i.product.ingredients.length > 0, voided: false })
/** The screen is told which steps are possible, so that only the server knows the rules. */
const kitchenItem = (i: Dish, now = new Date()) => ({
  ...((s) => ({ nextStage: s.on ?? null, backStage: s.back ?? null }))(inKitchen.includes(i.order.status) ? dishSteps(i.order, step(i), now) : {}),
  orderId: i.orderId, orderedAt: i.order.createdAt.toISOString(), roundNumber: i.order.roundNumber, orderNote: i.order.deliveryNote, productId: i.productId, otherHalfProductId: i.otherHalfProductId,
  id: i.id, orderNumber: String(i.order.orderNumber), tableNumber: i.order.tableSession?.table.number ?? null, fulfilment: i.order.fulfilment, name: nameOfDish(i), nameAr: nameOfDishAr(i), variantName: i.variantName, variantNameAr: i.variantNameAr,
  choices: [
    ...i.removedNames.map((name, n) => ({ name, nameAr: i.removedNamesAr[n] ?? null, key: null, portion: 'WHOLE' as const, intensity: 'NORMAL' as const, isRemoval: true })),
    ...i.customizations.map((c) => ({ name: c.quantity > 1 ? `${c.quantity} × ${c.optionName}` : c.optionName, nameAr: c.optionNameAr && c.quantity > 1 ? `${c.quantity} × ${c.optionNameAr}` : c.optionNameAr, key: c.option?.ingredient?.key ?? null, portion: c.portion, intensity: c.intensity, isRemoval: false })),
  ],
  note: i.note, guestName: i.guestName, quantity: i.quantity, stage: i.kitchenStage, stageChangedAt: i.stageChangedAt?.toISOString() ?? null, dueAt: dueAt(i.order).toISOString(), allergens: i.allergens, containsHaram: i.containsHaram, isHalal: i.isHalal,
})
/** Who acts, with what they may do in this branch. */
export const actorIn = (branchId: string): Actor => { const { userId, access } = me(); return { type: 'STAFF', userId, permissions: new Set([...access.keys()].filter((p) => may(access, p, branchId))) } }

/** The orders of a branch and its kitchen. */
/** Somebody still has to do something. */
const running: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY']

export class Desk {
  private readonly db: Database
  readonly books: Books
  private readonly lines: Live
  readonly promotions: Promotions
  constructor(db: Database, books: Books, lines: Live, promotions: Promotions) { this.db = db; this.books = books; this.lines = lines; this.promotions = promotions }

  private view(rows: Parameters<typeof shownToStaff>[1]) { const { access } = me(); return shownToStaff(this.db, rows, (branchId) => may(access, 'customers.read', branchId)) }
  private async read(id: string) { const [o] = await this.view([await this.db.q.order.findUniqueOrThrow({ where: { id }, include: parts })]); return o }

  async list({ query }: Input) {
    const { branchId: asked, status, open, fulfilment, q } = query as { branchId?: string; status?: OrderStatus; open?: boolean; fulfilment?: FulfilmentType; q?: string }
    const branchId = oneBranch('orders.read', asked), limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor']), text = q && clean(q, 'q')
    const looksFor: Prisma.OrderWhereInput[] = text ? [
      ...(/^#?\d{1,15}$/.test(text) ? [{ orderNumber: BigInt(text.replace('#', '')) }] : []), { contactName: { contains: text, mode: 'insensitive' as const } },
      // Whoever may not see a phone number cannot find out by searching whose it is.
      ...(/^\+?\d{4,}$/.test(text) && may(me().access, 'customers.read', branchId) ? [{ contactPhone: { contains: text } }] : []),
    ] : []
    const rows = await this.db.q.order.findMany({ where: { branchId, ...(after ? { id: { lt: after } } : {}), AND: [...(status ? [{ status }] : []), ...(open === undefined ? [] : [{ status: open ? { in: running } : { notIn: running } }])], ...(fulfilment ? { fulfilment } : {}), ...(looksFor.length ? { OR: looksFor } : {}) }, orderBy: { id: 'desc' }, take: limit + 1, include: parts })
    return { items: await this.view(rows.slice(0, limit)), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  /** Before `one`: Nest takes the first address that fits, and "events" would be the id of an order. */
  events({ query }: Input, req: Request, res: Response) {
    const branchId = oneBranch('orders.read', query['branchId'] as string | undefined), who = me()
    return this.lines.stream(req, res, `branch:${branchId}`, () => stillMay(this.db, who, 'orders.read', branchId))
  }
  async one({ params }: Input) {
    const o = await this.db.q.order.findUnique({ where: { id: params['id'] ?? '' }, select: { id: true, branchId: true } })
    if (!o) throw new DomainError('NOT_FOUND')
    mustBeIn('orders.read', o.branchId)
    return this.read(o.id)
  }

  /** Holds the order while something is changed, and answers with how it is afterwards. */
  private change(id: string, permission: string, work: (o: Awaited<ReturnType<typeof lockOrder>>, by: Actor) => Promise<void>) {
    return this.db.transaction(async () => {
      const o = await lockOrder(this.db, id)
      mustBeIn(permission, o.branchId)
      await work(o, actorIn(o.branchId))
      return this.read(id)
    })
  }
  accept({ params, body }: Input<{ prepMinutes: number }>) {
    return this.change(params['id'] ?? '', 'orders.accept', async ({ id }, by) => {
      const o = await this.db.q.order.findUniqueOrThrow({ where: { id } }), ready = o.scheduledFor ?? new Date(Date.now() + body.prepMinutes * MINUTE)
      // The way to the guest stays as long as it was when they ordered.
      const way = o.estimatedReadyAt && o.estimatedDeliveryAt ? o.estimatedDeliveryAt.getTime() - o.estimatedReadyAt.getTime() : null
      await this.db.q.order.update({ where: { id }, data: { estimatedReadyAt: ready, ...(way !== null ? { estimatedDeliveryAt: new Date(ready.getTime() + way) } : {}) } })
      await moveOrder(this.db, id, 'CONFIRMED', by)
    })
  }
  reject({ params, body }: Input<{ reason: string }>) { const reason = reasonOf(body); return this.change(params['id'] ?? '', 'orders.accept', ({ id }, by) => endOrder(this, id, 'REJECTED', by, reason)) }
  cancel({ params, body }: Input<{ reason: string }>) { const reason = reasonOf(body); return this.db.transaction(async () => { await cancelOrder(this, params['id'] ?? '', actorIn, reason); return this.read(params['id'] ?? '') }) }
  /** By hand, when nobody uses the kitchen screen. The dishes follow, or the kitchen would still show them. */
  status({ params, body: { to, version } }: Input<{ to: OrderStatus; version: number }>) {
    return this.change(params['id'] ?? '', 'orders.progress', async (o, by) => {
      if (o.version !== version) throw new DomainError('VERSION_CONFLICT')
      if (!byHand.includes(to)) throw new DomainError('ORDER_STATE_INVALID', { from: o.facts.status, to })
      const table = o.facts.fulfilment === 'DINE_IN', now = new Date(), stage: KitchenStage | undefined = to === 'READY' ? 'READY' : to === 'DELIVERED' && table ? 'SERVED' : undefined
      await moveOrder(this.db, o.id, to, by)
      if (stage) await this.db.q.orderItem.updateMany({ where: { orderId: o.id, kitchenStage: { notIn: [stage, 'SERVED'] } }, data: { kitchenStage: stage, stageChangedAt: now } })
      if (stage) await showStage(this.db, o.id)
      if (to === 'OUT_FOR_DELIVERY') await this.db.q.delivery.updateMany({ where: { orderId: o.id, pickedUpAt: null }, data: { status: 'PICKED_UP', pickedUpAt: now } })
      if (to === 'DELIVERED') await this.db.q.delivery.updateMany({ where: { orderId: o.id, deliveredAt: null }, data: { status: 'DELIVERED', deliveredAt: now, ...nowhere } })
    })
  }

  adjust({ params, body }: Input<Adjustment>) {
    const id = params['id'] ?? '', reason = reasonOf(body)
    return this.db.transaction(async () => { await adjustOrder(this, id, body, reason, me().userId); return this.read(id) })
  }

  /** What the kitchen has to make, the most urgent first. */
  async queue({ query }: Input) {
    const branchId = oneBranch('kitchen.read', query['branchId'] as string | undefined), { prepMinutes } = await this.db.q.branch.findUniqueOrThrow({ where: { id: branchId }, select: { prepMinutes: true } })
    const rows = await this.db.q.orderItem.findMany({
      where: { kitchenStage: { not: 'SERVED' }, adjustments: { none: { type: 'VOID' } }, order: { branchId, status: { in: ['CONFIRMED', 'PREPARING', 'READY'] }, OR: [{ scheduledFor: null }, { scheduledFor: { lte: new Date(Date.now() + (prepMinutes + AHEAD) * MINUTE) } }] } },
      include: dish, take: 500,
    })
    return { items: rows.sort((a, b) => dueAt(a.order).getTime() - dueAt(b.order).getTime() || Number(a.order.orderNumber - b.order.orderNumber) || a.position - b.position).map((i) => kitchenItem(i)) }
  }
  stage({ params, body }: Input<{ stage: KitchenStage }>) { return this.move(params['id'] ?? '', body.stage, 'kitchen.progress') }
  served({ params }: Input) { return this.move(params['id'] ?? '', 'SERVED', 'tables.serve') }
  private move(id: string, to: KitchenStage, permission: string) {
    return this.db.transaction(async (tx) => {
      const found = await tx.orderItem.findUnique({ where: { id }, select: { orderId: true } })
      if (!found) throw new DomainError('NOT_FOUND')
      const { facts, branchId } = await lockOrder(this.db, found.orderId), now = new Date()
      mustBeIn(permission, branchId)
      // Read again now that nobody else can change it.
      const i = await tx.orderItem.findUniqueOrThrow({ where: { id }, include: { ...dish, adjustments: { where: { type: 'VOID' }, select: { id: true } } } })
      moveDish(facts, { ...step(i), voided: i.adjustments.length > 0 }, to, actorIn(branchId), now)
      await tx.orderItem.update({ where: { id }, data: { kitchenStage: to, stageChangedAt: now } })
      const next = followDishes((await lockOrder(this.db, found.orderId)).facts)
      for (const status of next) await moveOrder(this.db, found.orderId, status, { type: 'SYSTEM' })
      if (!next.length) { await showStage(this.db, found.orderId); await tell(this.db, found.orderId) }
      return kitchenItem(await tx.orderItem.findUniqueOrThrow({ where: { id }, include: dish }), now)
    })
  }
}

for (const [i, part] of [Database, Books, Live, Promotions].entries()) Inject(part)(Desk, undefined, i)
Controller()(Desk)
route(Desk, 'list', 'GET /staff/orders')
route(Desk, 'events', 'GET /staff/orders/events')
route(Desk, 'one', 'GET /staff/orders/{id}')
route(Desk, 'accept', 'POST /staff/orders/{id}/accept')
route(Desk, 'reject', 'POST /staff/orders/{id}/reject')
route(Desk, 'status', 'POST /staff/orders/{id}/status')
route(Desk, 'cancel', 'POST /staff/orders/{id}/cancel')
route(Desk, 'adjust', 'POST /staff/orders/{id}/adjustments')
route(Desk, 'queue', 'GET /staff/kitchen/queue')
route(Desk, 'stage', 'POST /staff/kitchen/items/{id}/stage')
route(Desk, 'served', 'POST /staff/order-items/{id}/served')
