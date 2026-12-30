import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { route, type Input } from '../../http.ts'
import { wrong } from '../../text.ts'
import { branchFilter } from '../access/access.ts'

/** Enough to recognise a number that somebody reads out, not enough to call it. */
const masked = (phone: string | null) => (phone ? `${phone.slice(0, 4)}${'•'.repeat(Math.max(0, phone.length - 6))}${phone.slice(-2)}` : '')

/** Customers with an account, for the staff. */
export class Customers {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** The newest account first. Somebody of one branch sees who ordered there, and counts only those orders. */
  async list({ query }: Input) {
    const { cursor, limit: asked = 20 } = query as { cursor?: string; limit?: number }, limit = Number(asked), branches = branchFilter('customers.read')
    if (cursor && !/^[0-9a-f-]{36}$/.test(cursor)) throw wrong('cursor', 'format')
    const real = { status: { notIn: ['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'] as const satisfies string[] }, ...(branches ? { branchId: { in: branches } } : {}) }
    const rows = await this.db.q.user.findMany({
      where: { kind: 'CUSTOMER', status: { not: 'DELETED' }, ...(branches ? { orders: { some: real } } : {}), ...(cursor ? { id: { lt: cursor } } : {}) },
      select: { id: true, fullName: true, phone: true }, orderBy: { id: 'desc' }, take: limit + 1 }), page = rows.slice(0, limit)
    const orders = await this.db.q.order.groupBy({ by: ['userId'], where: { ...real, userId: { in: page.map((u) => u.id) } }, _count: true, _max: { createdAt: true } })
    return {
      items: page.map((u) => { const o = orders.find((x) => x.userId === u.id); return { id: u.id, fullName: u.fullName, phoneMasked: masked(u.phone), orderCount: o?._count ?? 0, lastOrderAt: o?._max.createdAt?.toISOString() ?? null } }),
      nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
    }
  }
}
Inject(Database)(Customers, undefined, 0)
Controller()(Customers)
route(Customers, 'list', 'GET /staff/customers')
