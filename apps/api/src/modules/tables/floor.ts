import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, wrong } from '../../text.ts'
import { me, mustBeIn, oneBranch } from '../access/access.ts'
import { may } from '../access/access.rules.ts'
import { newToken, sha256 } from '../auth/secrets.ts'
import { Baskets } from '../cart/baskets.ts'
import { followDishes } from '../orders/orders.rules.ts'
import { lockOrder, moveOrder } from '../orders/move.ts'
import { addShare, changed, dropShares, giveUpShare, lockParty, lockShares, money, mustBeOpen, noWrongAmount, openShare, requestShown, shownBill, shownParties, shownParty, withTable, type ShareInput } from './party.ts'
import { addGuest, lockTable, openParty } from './tables.ts'
import { bill, mayClose } from './tables.rules.ts'

const MOST_HOURS_BACK = 48

/** What waiters and the till do with the party at a table. */
export class Floor {
  private readonly db: Database
  private readonly baskets: Baskets
  constructor(db: Database, baskets: Baskets) { this.db = db; this.baskets = baskets }

  private async party(tx: Tx, id: string, permission: string) {
    const s = await lockParty(tx, id)
    mustBeIn(permission, s.table.branchId)
    return s
  }
  /** Waiters, and the till, which closes the table after the last payment. */
  private get here() { return may(me().access, 'tables.serve') ? 'tables.serve' : 'payments.take' }
  private async free(tx: Tx, tableId: string) {
    if (await lockTable(tx, tableId)) throw new DomainError('TABLE_OCCUPIED')
    const t = await tx.diningTable.findUnique({ where: { id: tableId } })
    if (!t?.isActive) throw new DomainError('NOT_FOUND')
    mustBeIn('tables.serve', t.branchId)
    return t
  }
  private note(action: string, id: string, branchId: string, changes = {}) { return record(this.db, { action, entity: 'table_session', entityId: id, branchId, changes }) }

  /** The waiter stands there, so nothing has to be approved later. */
  open({ params, body }: Input<{ waiterUserId?: string }>) {
    return this.db.transaction(async (tx) => {
      const seen = await tx.diningTable.findUnique({ where: { id: params['id'] ?? '' }, select: { branchId: true } })
      if (!seen) throw new DomainError('NOT_FOUND')
      mustBeIn('tables.serve', seen.branchId)
      const t = await this.free(tx, params['id'] ?? ''), waiterUserId = body.waiterUserId ?? me().userId
      if (!(await tx.user.count({ where: { id: waiterUserId, kind: 'STAFF', status: 'ACTIVE', roles: { some: { OR: [{ branchId: null }, { branchId: t.branchId }] } } } }))) throw wrong('waiterUserId', 'unknown')
      const id = await openParty(tx, t, { approvedAt: new Date(), waiterUserId })
      await this.note('table.opened', id, t.branchId, { table: t.number })
      await changed(this.db, id)
      return shownParty(this.db, this.baskets, id)
    })
  }
  /** BR-41. The rounds that were waiting go to the kitchen now. */
  approve({ params }: Input) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const s = await this.party(tx, id, 'tables.serve')
      mustBeOpen(s)
      if (!s.approvedAt) {
        await tx.tableSession.update({ where: { id }, data: { approvedAt: new Date(), waiterUserId: s.waiterUserId ?? me().userId } })
        await this.note('table.approved', id, s.table.branchId, { table: s.table.number })
        for (const o of await tx.order.findMany({ where: { tableSessionId: id, status: 'PENDING' }, orderBy: { roundNumber: 'asc' }, select: { id: true } })) await moveOrder(this.db, o.id, 'CONFIRMED', { type: 'SYSTEM' })
        await changed(this.db, id)
      }
      return shownParty(this.db, this.baskets, id)
    })
  }
  /** Phones, rounds and parts of the bill stay with the party. */
  move({ params, body }: Input<{ tableId: string }>) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const s = await this.party(tx, id, 'tables.serve')
      mustBeOpen(s)
      if (body.tableId !== s.tableId) {
        const t = await this.free(tx, body.tableId)
        if (t.branchId !== s.table.branchId) throw wrong('tableId', 'place')
        await tx.tableSession.update({ where: { id }, data: { tableId: t.id } })
        await this.note('table.moved', id, t.branchId, { from: s.table.number, to: t.number })
        await changed(this.db, id)
      }
      return shownParty(this.db, this.baskets, id)
    })
  }
  /** For the waiter page and the till, which also shows what was closed today. */
  async all({ query }: Input) {
    const { branchId: asked, closedSince } = query as { branchId?: string; closedSince?: string }, branchId = oneBranch(this.here, asked), since = closedSince === undefined ? undefined : new Date(closedSince)
    if (since && Date.now() - since.getTime() > MOST_HOURS_BACK * 3_600_000) throw wrong('closedSince', 'range')
    return { items: await shownParties(this.db, this.baskets, { table: { branchId }, ...(since ? { OR: [{ closedAt: null }, { closedAt: { gte: since } }] } : { closedAt: null }) }) }
  }
  async one({ params }: Input) {
    const id = params['id'] ?? '', s = await this.db.q.tableSession.findUnique({ where: { id }, select: { table: { select: { branchId: true } } } })
    if (!s) throw new DomainError('NOT_FOUND')
    mustBeIn(this.here, s.table.branchId)
    return shownParty(this.db, this.baskets, id)
  }
  /** For somebody without a phone: dishes and a part of the bill can carry their name. Nobody ever gets this token. */
  guest({ params, body }: Input<{ displayName: string }>) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      mustBeOpen(await this.party(tx, id, this.here))
      await addGuest(tx, id, { id: newId(), displayName: clean(body.displayName, 'displayName'), tokenHash: sha256(newToken()), byStaff: true })
      await changed(this.db, id)
      return shownParty(this.db, this.baskets, id)
    })
  }
  /** BR-46. The phones at the table lose their access with it. */
  close({ params, body }: Input<{ reason?: string } | undefined>) {
    const id = params['id'] ?? '', reason = clean(body?.reason, 'reason') || undefined
    return this.db.transaction(async (tx) => {
      const s = await this.party(tx, id, this.here)
      if (s.status !== 'CLOSED') {
        await lockShares(tx, id)
        const { rounds, shares, rows } = await money(this.db, id), b = bill(rounds, shares, new Date())
        mayClose(b, may(me().access, 'orders.adjust', s.table.branchId), reason)
        noWrongAmount(rows)
        // Not while somebody's money is on its way.
        if (shares.some((x) => x.status !== 'PAID' && x.paymentPending)) throw new DomainError('SHARE_LOCKED')
        await dropShares(tx, shares.filter((x) => x.status !== 'PAID').map((x) => x.id))
        for (const o of await tx.order.findMany({ where: { tableSessionId: id, status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'] } }, orderBy: { roundNumber: 'asc' }, select: { id: true, status: true } })) {
          if (o.status === 'PENDING') { await moveOrder(this.db, o.id, 'CANCELLED', { type: 'SYSTEM' }, { reason: 'The party left before it was approved' }); continue }
          // Paid and gone: what was not tapped as served counts as served.
          await tx.orderItem.updateMany({ where: { orderId: o.id, kitchenStage: { not: 'SERVED' } }, data: { kitchenStage: 'SERVED', stageChangedAt: new Date() } })
          for (const to of followDishes((await lockOrder(this.db, o.id)).facts)) await moveOrder(this.db, o.id, to, { type: 'SYSTEM' })
        }
        await tx.serviceRequest.updateMany({ where: { sessionId: id, status: { not: 'DONE' } }, data: { status: 'DONE', handledAt: new Date(), handledByUserId: me().userId } })
        await tx.cart.updateMany({ where: { tableSessionId: id, status: 'ACTIVE' }, data: { status: 'ABANDONED' } })
        await tx.tableSession.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date() } })
        await this.note('table.closed', id, s.table.branchId, { table: s.table.number, ...(b.remainingMinor > 0n ? { writtenOffMinor: String(b.remainingMinor), reason: reason ?? '' } : {}) })
        await changed(this.db, id)
      }
      return shownParty(this.db, this.baskets, id)
    })
  }

  async calls({ query }: Input) {
    const branchId = oneBranch('tables.serve', query['branchId'] as string | undefined)
    return { items: (await this.db.q.serviceRequest.findMany({ where: { status: { not: 'DONE' }, session: { table: { branchId } } }, orderBy: { id: 'asc' }, include: withTable })).map(requestShown) }
  }
  done({ params }: Input) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const found = await tx.serviceRequest.findUnique({ where: { id }, include: withTable })
      if (!found) throw new DomainError('NOT_FOUND')
      mustBeIn('tables.serve', found.session.table.branchId)
      const { count } = await tx.serviceRequest.updateMany({ where: { id, status: { not: 'DONE' } }, data: { status: 'DONE', handledAt: new Date(), handledByUserId: me().userId } })
      if (count) await changed(this.db, found.sessionId)
      return requestShown(await tx.serviceRequest.findUniqueOrThrow({ where: { id }, include: withTable }))
    })
  }

  async bill({ params }: Input) {
    const id = params['id'] ?? '', s = await this.db.q.tableSession.findUnique({ where: { id }, select: { table: { select: { branchId: true } } } })
    if (!s) throw new DomainError('NOT_FOUND')
    mustBeIn('payments.take', s.table.branchId)
    return shownBill(this.db, id)
  }
  /** For a guest without a phone, or for the whole table. */
  share({ params, body }: Input<ShareInput>) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const s = await this.party(tx, id, 'payments.take'), guest = s.guests.find((g) => g.id === body.guestId)
      mustBeOpen(s)
      if (body.guestId && !guest) throw wrong('guestId', 'unknown')
      return addShare(this.db, id, body, guest)
    })
  }
  /** The guest changed their mind: the dishes are free again at once. */
  unshare({ params }: Input) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      mustBeOpen(await this.party(tx, id, 'payments.take'))
      await giveUpShare(this.db, await openShare(tx, id, params['shareId'] ?? ''))
    })
  }
}
for (const [i, part] of [Database, Baskets].entries()) Inject(part)(Floor, undefined, i)
Controller()(Floor)
route(Floor, 'open', 'POST /staff/tables/{id}/session')
route(Floor, 'all', 'GET /staff/table-sessions')
route(Floor, 'one', 'GET /staff/table-sessions/{id}')
route(Floor, 'guest', 'POST /staff/table-sessions/{id}/guests')
route(Floor, 'approve', 'POST /staff/table-sessions/{id}/approve')
route(Floor, 'move', 'POST /staff/table-sessions/{id}/move')
route(Floor, 'close', 'POST /staff/table-sessions/{id}/close')
route(Floor, 'calls', 'GET /staff/service-requests')
route(Floor, 'done', 'POST /staff/service-requests/{id}/done')
route(Floor, 'bill', 'GET /staff/table-sessions/{id}/bill')
route(Floor, 'share', 'POST /staff/table-sessions/{id}/shares')
route(Floor, 'unshare', 'DELETE /staff/table-sessions/{id}/shares/{shareId}')
