import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import type { ActorType } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { wrong } from '../../text.ts'
import { branchFilter } from '../access/access.ts'

/** Whoever is not one of the staff has no name here: the log outlives them and says nothing personal. */
const others: Record<ActorType, string> = { CUSTOMER: 'Customer', STAFF: 'Staff', SYSTEM: 'System', PROVIDER: 'Payment provider' }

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
    const people = await this.db.q.user.findMany({ where: { kind: 'STAFF', id: { in: page.flatMap((r) => (r.actorType === 'STAFF' && r.actorUserId ? [r.actorUserId] : [])) } }, select: { id: true, fullName: true } }), names = new Map(people.map((p) => [p.id, p.fullName]))
    return {
      items: page.map((r) => ({ id: r.id, actor: names.get(r.actorUserId ?? '') || others[r.actorType], action: r.action, entityType: r.entityType, entityId: r.entityId, changes: r.changes, createdAt: r.createdAt, branchId: r.branchId })),
      nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null,
    }
  }
}
Inject(Database)(History, undefined, 0)
Controller()(History)
route(History, 'list', 'GET /staff/audit-logs')
