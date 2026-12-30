import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma, ReviewStatus } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, orNothing, wrong } from '../../text.ts'
import { branchFilter, customer, mustBeIn } from '../access/access.ts'
import { pageAfter } from '../orders/orders.ts'

const withName = { user: { select: { fullName: true } } } satisfies Prisma.ReviewInclude
/** Everybody reads it, so only the first name. */
const shown = (r: Prisma.ReviewGetPayload<{ include: typeof withName }>) => ({ id: r.id, rating: r.rating, comment: r.comment, authorName: r.user?.fullName?.split(' ')[0] ?? 'Guest', status: r.status, createdAt: r.createdAt })

/** In the order of the database. */
const kinds: ReviewStatus[] = ['PENDING', 'PUBLISHED', 'HIDDEN']

/** What people who ate a dish say about it. */
export class Reviews {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** Only after delivery, once per dish of an order. It is read by the staff before anybody else sees it. */
  async add({ params, body }: Input<{ productId: string; rating: number; comment?: string }>) {
    const { userId } = customer(), orderId = params['id'] ?? '', { productId, rating, comment } = clean(body), id = newId()
    const had = await this.db.q.order.count({ where: { id: orderId, userId, status: 'DELIVERED', items: { some: { OR: [{ productId }, { otherHalfProductId: productId }], adjustments: { none: { type: 'VOID' } } } } } })
    const { count } = had ? await this.db.q.review.createMany({ data: { id, userId, orderId, productId, rating, comment: orNothing(comment) ?? null }, skipDuplicates: true }) : { count: 0 }
    if (!count) throw new DomainError('REVIEW_NOT_ALLOWED')
    return shown(await this.db.q.review.findUniqueOrThrow({ where: { id }, include: withName }))
  }
  /** Published ones, the newest first. */
  async list({ params, query }: Input) {
    const limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor']), product = await this.db.q.product.findFirst({ where: { slug: params['slug'] ?? '', isActive: true, deletedAt: null }, select: { id: true } })
    if (!product) throw new DomainError('NOT_FOUND')
    const rows = await this.db.q.review.findMany({ where: { productId: product.id, status: 'PUBLISHED', ...(after ? { id: { lt: after } } : {}) }, include: withName, orderBy: { id: 'desc' }, take: limit + 1 })
    return { items: rows.slice(0, limit).map(shown), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  /** For the staff: the ones that wait first, then the published and the hidden ones, each the newest first. */
  async all({ query }: Input) {
    const limit = Number(query['limit'] ?? 20), only = query['status'] as ReviewStatus | undefined, branches = branchFilter('support.manage'), cursor = query['cursor']
    const [, at, last] = cursor === undefined ? [] : /^(PENDING|PUBLISHED|HIDDEN)\.([0-9a-f-]{36})$/.exec(String(cursor)) ?? []
    if (cursor !== undefined && !last) throw wrong('cursor', 'cursor')
    const rows = await this.db.q.review.findMany({
      where: { AND: [only ? { status: only } : {}, branches ? { order: { branchId: { in: branches } } } : {}, last ? { OR: [{ status: at as ReviewStatus, id: { lt: last } }, { status: { in: kinds.slice(kinds.indexOf(at as ReviewStatus) + 1) } }] } : {}] },
      include: { ...withName, product: { select: { name: true, nameAr: true } }, order: { select: { orderNumber: true } } }, orderBy: [{ status: 'asc' }, { id: 'desc' }], take: limit + 1 }), page = rows.slice(0, limit), end = page.at(-1)
    return { items: page.map((r) => ({ ...shown(r), productId: r.productId, productName: r.product.name, productNameAr: r.product.nameAr, orderNumber: String(r.order.orderNumber) })), nextCursor: end && rows.length > limit ? `${end.status}.${end.id}` : null }
  }
  /** The stars of the dish follow at once: they count only what is published. */
  moderate({ params, body: { status } }: Input<{ status: ReviewStatus }>) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const old = await tx.review.findUnique({ where: { id }, include: { order: { select: { branchId: true } } } })
      if (!old) throw new DomainError('NOT_FOUND')
      const { productId, order: { branchId } } = old
      mustBeIn('support.manage', branchId)
      // Two people who publish two reviews of one dish: the second counts the first as well.
      await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId}::uuid FOR UPDATE`
      const now = await tx.review.update({ where: { id }, data: { status }, include: withName }), stars = await tx.review.aggregate({ where: { productId, status: 'PUBLISHED' }, _avg: { rating: true }, _count: true })
      await tx.product.update({ where: { id: productId }, data: { ratingAverage: stars._avg.rating === null ? null : Math.round(stars._avg.rating * 10) / 10, ratingCount: stars._count } })
      await record(this.db, { action: 'review.moderated', entity: 'review', entityId: id, branchId, changes: { from: old.status, to: status } })
      return shown(now)
    })
  }
}
Inject(Database)(Reviews, undefined, 0)
Controller()(Reviews)
route(Reviews, 'add', 'POST /orders/{id}/reviews')
route(Reviews, 'list', 'GET /products/{slug}/reviews')
route(Reviews, 'all', 'GET /staff/reviews')
route(Reviews, 'moderate', 'PATCH /staff/reviews/{id}')
