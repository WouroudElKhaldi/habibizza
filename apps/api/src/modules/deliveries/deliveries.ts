import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { businessDay } from '../../business.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import type { DeliveryStatus, OrderStatus } from '../../generated/prisma/enums.ts'
import { route, type Input, type Request, type Response } from '../../http.ts'
import { Limits } from '../../limits.ts'
import { Live } from '../../live.ts'
import { emit } from '../../outbox.ts'
import { clean, wrong } from '../../text.ts'
import { branchFilter, me, mustBeIn, oneBranch } from '../access/access.ts'
import { accessOf, may } from '../access/access.rules.ts'
import { stillMay } from '../access/still.ts'
import { allPermissions, holderFrom, holderParts } from '../auth/identity.ts'
import { KeyRing, same } from '../auth/secrets.ts'
import { dueOf } from '../orders/adjust.rules.ts'
import { actorIn } from '../orders/desk.ts'
import { endOrder, nowhere } from '../orders/end.ts'
import { lockOrder, moveOrder, tell } from '../orders/move.ts'
import { dueAt, handoverCode, linesOf } from '../orders/view.ts'
import { Books } from '../payments/books.ts'
import { isPaid } from '../payments/payments.rules.ts'
import { Promotions } from '../promotions/promotions.ts'

/** The orders whose trip can still be given to somebody. */
const open: readonly OrderStatus[] = ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'], over: readonly DeliveryStatus[] = ['DELIVERED', 'FAILED']
/** What must have happened before. */
const before: Partial<Record<DeliveryStatus, readonly DeliveryStatus[]>> = { PICKED_UP: ['ASSIGNED'], ARRIVED: ['PICKED_UP'], DELIVERED: ['PICKED_UP', 'ARRIVED'], FAILED: ['PICKED_UP', 'ARRIVED'] }
/** A phone may send its position as often as it wants; the map moves this often. */
const EVERY = 5_000, OLD = 60_000

const parts = { rider: { select: { fullName: true } }, order: { include: { adjustments: true, payments: { select: { status: true } }, branch: { select: { prepMinutes: true } }, items: { orderBy: { position: 'asc' }, include: { customizations: { orderBy: { id: 'asc' } } } } } } } satisfies Prisma.DeliveryInclude
const onTheWay = ['line1', 'line2', 'area', 'city', 'latitude', 'longitude', 'instructions'] as const
const shown = ({ id, status, rider, order: o }: Prisma.DeliveryGetPayload<{ include: typeof parts }>) => {
  // Where a guest lives is only for the way there (T-42).
  const running = open.includes(o.status) && !over.includes(status), at = (o.deliveryAddress ?? {}) as Prisma.JsonObject
  return {
    id, orderNumber: String(o.orderNumber), orderStatus: o.status, createdAt: o.createdAt.toISOString(), dueAt: dueAt(o).toISOString(), status, riderName: rider?.fullName ?? null, collectMinor: running && !o.payments.some((p) => isPaid(p.status)) ? Number(dueOf(o)) : 0,
    address: running ? { ...Object.fromEntries(onTheWay.map((k) => [k, at[k] ?? null])), contactName: o.contactName, contactPhone: o.contactPhone, note: o.deliveryNote } : {},
    items: running ? linesOf(o) : [],
  }
}

export class Deliveries {
  private readonly db: Database
  readonly books: Books
  readonly promotions: Promotions
  private readonly ring: KeyRing
  private readonly limits: Limits
  private readonly lines: Live
  constructor(db: Database, books: Books, promotions: Promotions, ring: KeyRing, limits: Limits, lines: Live) { this.db = db; this.books = books; this.promotions = promotions; this.ring = ring; this.limits = limits; this.lines = lines }

  private async read(id: string) { return shown(await this.db.q.delivery.findUniqueOrThrow({ where: { id }, include: parts })) }
  /** The trip and its order, held until the transaction ends. */
  private async lock(id: string, permission: string) {
    const found = await this.db.q.delivery.findUnique({ where: { id }, select: { orderId: true, order: { select: { branchId: true } } } })
    if (!found) throw new DomainError('NOT_FOUND')
    mustBeIn(permission, found.order.branchId)
    const { facts } = await lockOrder(this.db, found.orderId)
    return { ...(await this.db.q.delivery.findUniqueOrThrow({ where: { id } })), branchId: found.order.branchId, orderStatus: facts.status }
  }

  /** Whoever gives out trips sees all of them, a rider only their own. The most urgent first. */
  async list({ query }: Input) {
    const { userId, access } = me(), branches = branchFilter('deliveries.read', query['branchId'] as string | undefined), given = access.get('deliveries.assign')
    const mine: Prisma.DeliveryWhereInput = given === 'everywhere' ? {} : { OR: [{ riderUserId: userId }, { order: { branchId: { in: [...(given ?? [])] } } }] }
    const rows = await this.db.q.delivery.findMany({ where: { AND: [mine, { status: { notIn: [...over] }, order: { ...(branches ? { branchId: { in: branches } } : {}), status: { in: [...open] } } }] }, include: parts, orderBy: { id: 'asc' }, take: 200 })
    return { items: rows.map(shown).toSorted((a, b) => a.dueAt.localeCompare(b.dueAt)), today: await this.today(userId) }
  }
  /** Cash stays in the pocket of the rider until the till has taken it, also overnight. */
  private async today(userId: string) {
    const now = new Date(), done = await this.db.q.delivery.findMany({ where: { riderUserId: userId, status: 'DELIVERED', OR: [{ deliveredAt: { gt: new Date(now.getTime() - 30 * 3_600_000) } }, { order: { paymentMethod: 'CASH_ON_DELIVERY', payments: { none: { capturedAt: { not: null } } } } }] }, select: { deliveredAt: true, order: { select: { paymentMethod: true, totalMinor: true, adjustments: { select: { amountMinor: true } }, branch: { select: { timezone: true } }, payments: { where: { capturedAt: { not: null } }, select: { id: true } } } } } })
    return {
      delivered: done.filter((d) => d.deliveredAt && businessDay(d.deliveredAt, d.order.branch.timezone) === businessDay(now, d.order.branch.timezone)).length,
      cashMinor: done.reduce((all, { order: o }) => all + (o.paymentMethod === 'CASH_ON_DELIVERY' && !o.payments.length ? Number(dueOf(o)) : 0), 0),
    }
  }
  /** A rider hears about their own trips, whoever gives them out about the branch. */
  events({ query }: Input, req: Request, res: Response) {
    const who = me(), branchId = may(who.access, 'deliveries.assign') ? oneBranch('deliveries.assign', query['branchId'] as string | undefined) : undefined
    return this.lines.stream(req, res, branchId ? `branch:${branchId}` : `staff:${who.userId}`, () => stillMay(this.db, who, branchId ? 'deliveries.assign' : 'deliveries.read', branchId))
  }
  /** Who can take a trip in this branch. */
  private async able(branchId: string, id?: string) {
    const [all, people] = await Promise.all([allPermissions(this.db), this.db.q.user.findMany({
      where: { kind: 'STAFF', status: 'ACTIVE', ...(id ? { id } : {}) },
      select: { ...holderParts, id: true, fullName: true, staffShifts: { where: { endedAt: null, branchId }, select: { id: true } }, _count: { select: { deliveries: { where: { status: { in: ['ASSIGNED', 'PICKED_UP', 'ARRIVED'] }, order: { status: { in: [...open] } } } } } } },
    })])
    return people.filter((p) => may(accessOf(holderFrom(p), all, new Date()), 'deliveries.progress', branchId))
  }
  async riders({ query }: Input) {
    const people = await this.able(oneBranch('deliveries.assign', query['branchId'] as string | undefined))
    const items = people.map((p) => ({ id: p.id, fullName: p.fullName ?? '', onShift: p.staffShifts.length > 0, running: p._count.deliveries }))
    return { items: items.toSorted((a, b) => Number(b.onShift) - Number(a.onShift) || a.running - b.running || a.fullName.localeCompare(b.fullName)) }
  }

  /** Also to somebody else on the way, when the first rider cannot go on. */
  assign({ params, body }: Input<{ riderUserId: string }>) {
    return this.db.transaction(async (tx) => {
      const id = params['id'] ?? '', d = await this.lock(id, 'deliveries.assign')
      if (!open.includes(d.orderStatus) || over.includes(d.status)) throw new DomainError('ORDER_STATE_INVALID', { from: d.status, to: 'ASSIGNED' })
      if (!(await this.able(d.branchId, body.riderUserId)).length) throw wrong('riderUserId', 'rider')
      if (d.riderUserId !== body.riderUserId) {
        await tx.delivery.update({ where: { id }, data: { riderUserId: body.riderUserId, assignedAt: new Date(), arrivedAt: null, status: d.orderStatus === 'OUT_FOR_DELIVERY' ? 'PICKED_UP' : 'ASSIGNED', ...nowhere } })
        await record(this.db, { action: 'delivery.assigned', entity: 'order', entityId: d.orderId, branchId: d.branchId, changes: { riderUserId: body.riderUserId } })
        await tell(this.db, d.orderId)
        // The first rider is no longer part of the order, so the line above does not reach them.
        if (d.riderUserId) await emit(this.db, { type: 'delivery.taken', about: d.orderId, data: { orderId: d.orderId }, live: [`staff:${d.riderUserId}`] })
      }
      return this.read(id)
    })
  }

  status({ params, body: { to, handoverCode: code, failureReason } }: Input<{ to: DeliveryStatus; handoverCode?: string; failureReason?: string }>) {
    return this.db.transaction(async (tx) => {
      const id = params['id'] ?? '', d = await this.lock(id, 'deliveries.progress'), { userId, access } = me(), by = actorIn(d.branchId), now = new Date()
      // The trip of somebody else looks as if it did not exist, except for those who give them out.
      if (d.riderUserId !== userId && !may(access, 'deliveries.assign', d.branchId)) throw new DomainError('NOT_FOUND')
      if (!before[to]?.includes(d.status)) throw new DomainError('ORDER_STATE_INVALID', { from: d.status, to })
      const save = (data: Prisma.DeliveryUncheckedUpdateInput) => tx.delivery.update({ where: { id }, data: { status: to, ...data } })
      if (to === 'PICKED_UP') { await save({ pickedUpAt: now }); await moveOrder(this.db, d.orderId, 'OUT_FOR_DELIVERY', by) }
      if (to === 'ARRIVED') { await save({ arrivedAt: now, ...nowhere }); await tell(this.db, d.orderId) }
      if (to === 'DELIVERED') {
        // Four digits are quickly guessed. The count stays when this request is taken back.
        if (code) await this.limits.hit('handover', id, 5, 600)
        const codeOk = code !== undefined && same(Buffer.from(code), Buffer.from(handoverCode(this.ring.keys, d.orderId)))
        // Who gives out the trips may finish without a code. A wrong one is wrong for everybody.
        if (code !== undefined && !codeOk) throw new DomainError('HANDOVER_CODE_INVALID')
        await save({ deliveredAt: now, ...nowhere })
        await moveOrder(this.db, d.orderId, 'DELIVERED', by, { codeOk })
      }
      if (to === 'FAILED') {
        const reason = clean(failureReason, 'failureReason')
        if (!reason) throw wrong('failureReason', 'required')
        await endOrder(this, d.orderId, 'CANCELLED', by, reason)
      }
      await record(this.db, { action: 'delivery.status', entity: 'order', entityId: d.orderId, branchId: d.branchId, changes: { from: d.status, to } })
      return this.read(id)
    })
  }

  /** Only between pick-up and arrival (T-43), and only the last place: nobody can see later where a rider has been. */
  async location({ body: { latitude, longitude, at } }: Input<{ latitude: number; longitude: number; accuracyM: number; at: string }>) {
    const now = Date.now(), locatedAt = new Date(Math.min(new Date(at).getTime(), now))
    if (locatedAt.getTime() < now - OLD) return
    await this.db.transaction(async (tx) => {
      const moved = await tx.delivery.updateManyAndReturn({
        where: { riderUserId: me().userId, status: 'PICKED_UP', order: { status: 'OUT_FOR_DELIVERY' }, OR: [{ locatedAt: null }, { locatedAt: { lt: new Date(locatedAt.getTime() - EVERY) } }] },
        data: { lastLatitude: latitude, lastLongitude: longitude, locatedAt }, select: { orderId: true },
      })
      // Events are kept for a while, so the place itself is never in one.
      for (const { orderId } of moved) await emit(this.db, { type: 'order.position', about: orderId, data: { orderId }, live: [`order:${orderId}`] })
    })
  }
}

for (const [i, part] of [Database, Books, Promotions, KeyRing, Limits, Live].entries()) Inject(part)(Deliveries, undefined, i)
Controller()(Deliveries)
route(Deliveries, 'list', 'GET /staff/deliveries')
route(Deliveries, 'events', 'GET /staff/deliveries/events')
route(Deliveries, 'riders', 'GET /staff/riders')
route(Deliveries, 'assign', 'POST /staff/deliveries/{id}/assign')
route(Deliveries, 'status', 'POST /staff/deliveries/{id}/status')
route(Deliveries, 'location', 'POST /staff/deliveries/location')
