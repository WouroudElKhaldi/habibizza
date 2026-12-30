import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import type { ActorType } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { wrong } from '../../text.ts'
import { branchFilter } from '../access/access.ts'

/** Whoever is not one of the staff has no name here: the log outlives them and says nothing personal. */
const others: Record<ActorType, string> = { CUSTOMER: 'Customer', STAFF: 'Staff', SYSTEM: 'System', PROVIDER: 'Payment provider' }

/** What an entry can be about, and what that is called now. Customers are never named. */
const named: Record<string, (q: Tx, where: { id: { in: string[] } }) => Promise<{ id: string; name: string | null }[]>> = {
  user: async (q, where) => (await q.user.findMany({ where: { ...where, kind: 'STAFF' }, select: { id: true, fullName: true } })).map((u) => ({ id: u.id, name: u.fullName })),
  order: async (q, where) => (await q.order.findMany({ where, select: { id: true, orderNumber: true } })).map((o) => ({ id: o.id, name: `#${o.orderNumber}` })),
  table: async (q, where) => (await q.diningTable.findMany({ where, select: { id: true, number: true } })).map((t) => ({ id: t.id, name: t.number })),
  table_session: async (q, where) => (await q.tableSession.findMany({ where, select: { id: true, table: { select: { number: true } } } })).map((s) => ({ id: s.id, name: s.table.number })),
  product: (q, where) => q.product.findMany({ where, select }),
  category: (q, where) => q.category.findMany({ where, select }),
  option_group: (q, where) => q.customizationGroup.findMany({ where, select }),
  option: (q, where) => q.customizationOption.findMany({ where, select }),
  ingredient: (q, where) => q.ingredient.findMany({ where, select }),
  promotion: (q, where) => q.promotion.findMany({ where, select }),
  role: (q, where) => q.role.findMany({ where, select }),
  theme: (q, where) => q.theme.findMany({ where, select }),
  branch: (q, where) => q.branch.findMany({ where, select }),
}
const select = { id: true, name: true } as const

/** Who did what, newest first. Nobody can change or delete a line. */
export class History {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** Somebody who works in some branches sees only what happened in those, not what counts everywhere. */
  async list({ query }: Input) {
    const { branchId, cursor, from, to, limit: asked = 20 } = query as { branchId?: string; cursor?: string; from?: string; to?: string; limit?: number }, limit = Number(asked), branches = branchFilter('audit.read', branchId)
    if (cursor && !/^[0-9a-f-]{36}$/.test(cursor)) throw wrong('cursor', 'format')
    // The ids are made in the order of time.
    const rows = await this.db.q.auditLog.findMany({
      where: { ...(branches ? { branchId: { in: branches } } : {}), ...(cursor ? { id: { lt: cursor } } : {}), ...(from || to ? { createdAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lt: new Date(to) } : {}) } } : {}) },
      orderBy: { id: 'desc' }, take: limit + 1 }), page = rows.slice(0, limit)
    // One question per kind of thing on this page. The people who acted are staff, like the people an entry can be about.
    const wanted = new Map<string, Set<string>>(), want = (kind: string, id: string | null) => { if (id && named[kind]) wanted.set(kind, (wanted.get(kind) ?? new Set()).add(id)) }
    for (const r of page) { want(r.entityType, r.entityId); if (r.actorType === 'STAFF') want('user', r.actorUserId) }
    const found = await Promise.all([...wanted].map(async ([kind, ids]) => (await named[kind]?.(this.db.q, { id: { in: [...ids] } }) ?? []).map((x) => [`${kind} ${x.id}`, x.name] as const))), names = new Map(found.flat())
    return {
      items: page.map((r) => ({ id: r.id, actor: (r.actorType === 'STAFF' && names.get(`user ${r.actorUserId ?? ''}`)) || others[r.actorType], action: r.action, about: names.get(`${r.entityType} ${r.entityId ?? ''}`) || null, entityType: r.entityType, entityId: r.entityId, changes: r.changes, createdAt: r.createdAt, branchId: r.branchId })),
      nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
    }
  }
}
Inject(Database)(History, undefined, 0)
Controller()(History)
route(History, 'list', 'GET /staff/audit-logs')
