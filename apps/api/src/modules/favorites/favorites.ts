import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input } from '../../http.ts'
import { customer } from '../access/access.ts'
import { Catalog } from '../catalog/catalog.ts'
import { after, fromCursor, toCursor, type Place } from '../catalog/pages.ts'

/** How many of the last orders say what a customer likes. */
const ORDERS = 50

/** Dishes that a customer has saved, and dishes that fit what they ordered. */
export class Favorites {
  private readonly db: Database
  private readonly catalog: Catalog
  constructor(db: Database, catalog: Catalog) { this.db = db; this.catalog = catalog }

  /** The newest first. A dish that is not on the menu now is left out, and comes back with the menu. */
  async list({ query }: Input) {
    const { cursor, limit: asked = 20 } = query as { cursor?: string; limit?: number }, limit = Number(asked), from = cursor === undefined ? undefined : fromCursor(cursor)
    const [cards, rows] = await Promise.all([this.catalog.cards(), this.db.q.favorite.findMany({ where: { userId: customer().userId } })])
    const all = rows.flatMap((f) => { const card = cards.find((c) => c.id === f.productId); return card ? [{ card, place: [0, -f.createdAt.getTime(), f.productId] satisfies Place }] : [] })
      .sort((a, b) => after(a.place, b.place)).filter((x) => !from || after(x.place, from) > 0), page = all.slice(0, limit), last = page.at(-1)
    return { items: page.map((x) => x.card), nextCursor: last && all.length > limit ? toCursor(last.place) : null }
  }
  async add({ params }: Input) {
    const { userId } = customer(), productId = params['productId'] ?? ''
    if (!(await this.catalog.cards()).some((c) => c.id === productId)) throw new DomainError('NOT_FOUND')
    await this.db.q.favorite.createMany({ data: { userId, productId }, skipDuplicates: true })
  }

  /** First what they had, most often and then latest; after that the other dishes of the same categories, as on the menu. Without an order there is nothing to go by. */
  async recommended({ query }: Input) {
    const { cursor, limit: asked = 20 } = query as { cursor?: string; limit?: number }, limit = Number(asked), from = cursor === undefined ? undefined : fromCursor(cursor)
    const [cards, orders] = await Promise.all([this.catalog.cards(), this.db.q.order.findMany({
      where: { userId: customer().userId, status: 'DELIVERED' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: ORDERS,
      select: { createdAt: true, items: { where: { adjustments: { none: { type: 'VOID' } } }, select: { productId: true, otherHalfProductId: true, isHalal: true } } },
    })])
    const had = new Map<string, { times: number; last: number }>()
    for (const o of orders) for (const id of new Set(o.items.flatMap((x) => [x.productId, x.otherHalfProductId]))) if (id) { const h = had.get(id); had.set(id, { times: (h?.times ?? 0) + 1, last: h?.last ?? o.createdAt.getTime() }) }
    const liked = new Set(cards.flatMap((c) => had.has(c.id) ? c.categoryIds : []))
    // Who has only ever eaten halal is not offered anything else.
    const onlyHalal = orders.every((o) => o.items.every((x) => x.isHalal))
    const all = cards.flatMap((card, i) => {
      const h = had.get(card.id)
      if (h) return [{ card, place: [-h.times, -h.last, card.id] satisfies Place }]
      return card.categoryIds.some((c) => liked.has(c)) && (card.isHalal || !onlyHalal) ? [{ card, place: [1, i, card.id] satisfies Place }] : []
    }).sort((a, b) => after(a.place, b.place)).filter((x) => !from || after(x.place, from) > 0), page = all.slice(0, limit), last = page.at(-1)
    return { items: page.map((x) => x.card), nextCursor: last && all.length > limit ? toCursor(last.place) : null }
  }
  async remove({ params }: Input) { await this.db.q.favorite.deleteMany({ where: { userId: customer().userId, productId: params['productId'] ?? '' } }) }
}
Inject(Database)(Favorites, undefined, 0)
Inject(Catalog)(Favorites, undefined, 1)
Controller()(Favorites)
route(Favorites, 'list', 'GET /me/favorites')
route(Favorites, 'add', 'PUT /me/favorites/{productId}')
route(Favorites, 'remove', 'DELETE /me/favorites/{productId}')
route(Favorites, 'recommended', 'GET /me/recommendations')
