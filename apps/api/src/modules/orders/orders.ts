import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input, type Request, type Response } from '../../http.ts'
import { Live } from '../../live.ts'
import { clean, wrong } from '../../text.ts'
import { customer, whose } from '../access/access.ts'
import { KeyRing } from '../auth/secrets.ts'
import { Books } from '../payments/books.ts'
import { shown as payment } from '../payments/payments.ts'
import { Promotions } from '../promotions/promotions.ts'
import { endOrder } from './end.ts'
import { lockOrder } from './move.ts'
import { parts, shown } from './view.ts'

/** The orders of the person who asks. An order of somebody else looks as if it did not exist. */
export class Orders {
  private readonly db: Database
  readonly books: Books
  private readonly ring: KeyRing
  private readonly lines: Live
  readonly promotions: Promotions
  constructor(db: Database, books: Books, ring: KeyRing, lines: Live, promotions: Promotions) { this.db = db; this.books = books; this.ring = ring; this.lines = lines; this.promotions = promotions }

  private async mine(id = '') {
    const o = await this.db.q.order.findFirst({ where: { id, ...whose() }, include: parts })
    if (!o) throw new DomainError('NOT_FOUND')
    return o
  }
  async list({ query }: Input) {
    const limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor'])
    const rows = await this.db.q.order.findMany({ where: { userId: customer().userId, ...(after ? { id: { lt: after } } : {}) }, orderBy: { id: 'desc' }, take: limit + 1, include: parts })
    return { items: rows.slice(0, limit).map((o) => shown(o, this.ring.keys)), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  async one({ params }: Input) { return shown(await this.mine(params['id']), this.ring.keys) }
  async receipt({ params }: Input) { const o = await this.mine(params['id']); return { order: shown(o, this.ring.keys), payments: o.payments.map(payment) } }
  /** BR-32: until the first dish is in the oven. */
  cancel({ params, body }: Input<{ reason: string }>) {
    const id = params['id'] ?? '', reason = reasonOf(body)
    return this.db.transaction(async () => {
      await lockOrder(this.db, id)
      await this.mine(id)
      await endOrder(this, id, 'CANCELLED', { type: 'CUSTOMER' }, reason)
      return shown(await this.mine(id), this.ring.keys)
    })
  }
  events({ params }: Input, req: Request, res: Response) {
    const who = whose(), id = params['id'] ?? '', session = 'userId' in who ? customer() : undefined
    return this.lines.stream(req, res, `order:${id}`, async () =>
      (!session || (await this.db.apart.session.count({ where: { id: session.sessionId, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: 'ACTIVE' } } })) > 0) && (await this.db.apart.order.count({ where: { id, ...who } })) > 0)
  }
}
export function pageAfter(cursor: unknown) {
  if (cursor === undefined) return undefined
  if (typeof cursor !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cursor)) throw wrong('cursor', 'format')
  return cursor
}
export function reasonOf(body: { reason: string }) {
  const reason = clean(body.reason, 'reason')
  if (!reason) throw wrong('reason', 'required')
  return reason
}

for (const [i, part] of [Database, Books, KeyRing, Live, Promotions].entries()) Inject(part)(Orders, undefined, i)
Controller()(Orders)
route(Orders, 'list', 'GET /orders')
route(Orders, 'one', 'GET /orders/{id}')
route(Orders, 'events', 'GET /orders/{id}/events')
route(Orders, 'cancel', 'POST /orders/{id}/cancel')
route(Orders, 'receipt', 'GET /orders/{id}/receipt')
