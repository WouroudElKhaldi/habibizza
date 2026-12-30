import { randomInt } from 'node:crypto'
import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { PaymentMethod, ServiceRequestType } from '../../generated/prisma/enums.ts'
import { context, route, type Input, type Request, type Response } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Limits, Strict } from '../../limits.ts'
import { Live } from '../../live.ts'
import { emit } from '../../outbox.ts'
import { clean, wrong } from '../../text.ts'
import { newToken, sha256 } from '../auth/secrets.ts'
import { factsOf as branchFacts, withHours } from '../branches/branches.ts'
import { isOpen, nextOpening } from '../branches/branches.rules.ts'
import { Baskets, type ItemChange, type ItemInput } from '../cart/baskets.ts'
import { Placing } from '../orders/place.ts'
import { isOpen as isPending } from '../payments/payments.rules.ts'
import { Payments } from '../payments/payments.ts'
import { addShare, CASH_MINUTES, changed, dropShares, inMinutes, lockParty, lockShares, mustBeOpen, requestShown, SHARE_MINUTES, shownBill, shownParty, stillFree, withTable, type ShareInput } from './party.ts'

const MOST_GUESTS = 50
/** The guest at the table who asks. The door has checked that the party is still there. */
function guest() {
  const t = context()?.table
  if (!t) throw new DomainError('UNAUTHENTICATED')
  return t
}

/** A new party with its shared basket. The table must be locked and free. */
export async function openParty(tx: Tx, table: { id: string; branchId: string }, more: { approvedAt: Date | null; waiterUserId?: string }) {
  const id = newId()
  await tx.tableSession.create({ data: { id, tableId: table.id, joinCode: String(randomInt(10_000)).padStart(4, '0'), ...more, carts: { create: { id: newId(), branchId: table.branchId, fulfilment: 'DINE_IN' } } } })
  return id
}
/** Call it with the table or the party locked. Two guests with one name could not tell their dishes apart. */
export async function addGuest(tx: Tx, sessionId: string, g: { id: string; displayName: string; tokenHash: string }) {
  if (!g.displayName) throw wrong('displayName', 'required')
  const all = await tx.tableGuest.findMany({ where: { sessionId }, select: { displayName: true } })
  if (all.some((x) => x.displayName.toLowerCase() === g.displayName.toLowerCase())) throw wrong('displayName', 'taken')
  if (all.length >= MOST_GUESTS) throw wrong('displayName', 'tooMany')
  await tx.tableGuest.create({ data: { ...g, sessionId, colorIndex: all.length } })
}
/** Two people who scan at the same moment come one after the other. */
export async function lockTable(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM dining_tables WHERE id = ${id}::uuid FOR UPDATE`
  return tx.tableSession.findFirst({ where: { tableId: id, status: { not: 'CLOSED' } }, include: { guests: true } })
}

/** What guests do at a table with their phone, without an account: join, order together, ask for something, pay. */
export class Tables {
  private readonly db: Database
  private readonly baskets: Baskets
  private readonly placing: Placing
  private readonly payments: Payments
  private readonly lines: Live
  private readonly limits: Limits
  constructor(db: Database, baskets: Baskets, placing: Placing, payments: Payments, lines: Live, limits: Limits) { this.db = db; this.baskets = baskets; this.placing = placing; this.payments = payments; this.lines = lines; this.limits = limits }

  private async table(qrToken = '') {
    const now = new Date(), t = await this.db.q.diningTable.findUnique({ where: { qrToken }, include: { branch: { include: withHours(now) }, sessions: { where: { status: { not: 'CLOSED' } }, include: { guests: { where: { leftAt: null }, select: { id: true } } } } } })
    if (!t?.isActive || !t.branch.isActive || !t.branch.acceptsDineIn) throw new DomainError('TABLE_INACTIVE')
    const facts = branchFacts(t.branch)
    return { ...t, party: t.sessions[0], open: isOpen(facts, now), opensAt: nextOpening(facts, now) }
  }
  async preview({ params }: Input) {
    const t = await this.table(params['qrToken']), guestCount = t.party?.guests.length ?? 0
    return { tableId: t.id, tableNumber: t.number, branch: { id: t.branchId, name: t.branch.name, nameAr: t.branch.nameAr }, isOpenNow: t.open, isTaken: guestCount > 0, guestCount }
  }
  /** BR-40. The first one opens the table, the next ones type the code that stands on the phones of the others. */
  async join({ params, body }: Input<{ displayName: string; joinCode?: string }>) {
    const c = context(), known = c?.table, displayName = clean(body.displayName, 'displayName'), t = await this.table(params['qrToken'])
    if (known && known.sessionId === t.party?.id) return { guestToken: known.token, session: await shownParty(this.db, this.baskets, known.sessionId, known.guestId) }
    await this.limits.hit('join', c?.ip ?? 'unknown', 60, 600)
    if (!displayName) throw wrong('displayName', 'required')
    if (t.party?.guests.length) await this.code(t.party, body.joinCode)
    else if (!t.party && !t.open) throw new DomainError('BRANCH_CLOSED', { opensAt: t.opensAt?.toISOString() ?? null })
    const guestToken = newToken(), id = newId()
    return this.db.transaction(async (tx) => {
      const now = await lockTable(tx, t.id)
      // Somebody else was faster and sits there now: with them only with the code.
      if (now?.guests.length && now.id !== t.party?.id) throw new DomainError('JOIN_CODE_REQUIRED')
      if (now?.guests.length && !t.party?.guests.length) throw new DomainError('JOIN_CODE_REQUIRED')
      const sessionId = now?.id ?? await openParty(tx, t, { approvedAt: t.branch.approveFirstRound ? null : new Date() })
      await addGuest(tx, sessionId, { id, displayName, tokenHash: sha256(guestToken) })
      await changed(this.db, sessionId)
      return { guestToken, session: await shownParty(this.db, this.baskets, sessionId, id) }
    })
  }
  /** Counted before it is compared, so that many tries at once are still only ten. A right one is not counted. */
  private async code(party: { id: string; joinCode: string }, given: string | undefined) {
    if (!given) throw new DomainError('JOIN_CODE_REQUIRED')
    await this.limits.hit('join-code', party.id, 10, 600)
    if (given !== party.joinCode) throw new DomainError('JOIN_CODE_INVALID')
    await this.limits.back('join-code', party.id, 600)
  }

  session() { const { sessionId, guestId } = guest(); return shownParty(this.db, this.baskets, sessionId, guestId) }
  events(_: Input, req: Request, res: Response) {
    const { sessionId, guestId } = guest()
    return this.lines.stream(req, res, `table:${sessionId}`, async () => (await this.db.apart.tableGuest.count({ where: { id: guestId, leftAt: null, session: { status: { not: 'CLOSED' } } } })) > 0)
  }

  /** The shared basket. Everybody changes only their own dishes; the basket module checks that. */
  private basket<T>(work: (cartId: string, guestId: string) => Promise<T>) {
    const { sessionId, guestId } = guest()
    return this.db.transaction(async (tx) => {
      mustBeOpen(await lockParty(tx, sessionId))
      const cart = await tx.cart.findFirstOrThrow({ where: { tableSessionId: sessionId, status: 'ACTIVE' }, select: { id: true } }), answer = await work(cart.id, guestId)
      await changed(this.db, sessionId)
      return answer
    })
  }
  add({ body }: Input<ItemInput & { cartVersion: number }>) { return this.basket((cart, me) => this.baskets.add(cart, body, me)) }
  edit({ params, body }: Input<ItemChange>) { return this.basket((cart, me) => this.baskets.edit(cart, params['id'] ?? '', body, me)) }
  drop({ params, query }: Input) { return this.basket((cart, me) => this.baskets.drop(cart, params['id'] ?? '', Number(query['cartVersion']), me)) }
  round({ body }: Input<{ cartVersion: number }>) { return this.placing.round(guest().sessionId, body.cartVersion) }

  /** Asking twice for the same thing is one call. */
  ask({ body }: Input<{ type: ServiceRequestType; note?: string; shareId?: string }>) {
    const { sessionId } = guest(), { type, shareId } = body, note = clean(body.note, 'note') || null
    return this.db.transaction(async (tx) => {
      mustBeOpen(await lockParty(tx, sessionId))
      if (shareId && (type !== 'CASH' || !(await tx.billShare.count({ where: { id: shareId, sessionId, status: { in: ['DRAFT', 'LOCKED'] } } })))) throw wrong('shareId', 'unknown')
      return this.call(tx, sessionId, type, shareId ?? null, note)
    })
  }
  private async call(tx: Tx, sessionId: string, type: ServiceRequestType, shareId: string | null, note: string | null) {
    const old = await tx.serviceRequest.findFirst({ where: { sessionId, type, shareId, status: { not: 'DONE' } }, include: withTable })
    if (old) return requestShown(old)
    const r = await tx.serviceRequest.create({ data: { id: newId(), sessionId, type, shareId, note }, include: withTable })
    if (type === 'BILL') await tx.tableSession.update({ where: { id: sessionId }, data: { status: 'BILLING' } })
    await emit(this.db, { type: 'table.called', about: r.id, data: { requestId: r.id, sessionId, type }, live: [`table:${sessionId}`, `branch:${r.session.table.branchId}`] })
    await changed(this.db, sessionId)
    return requestShown(r)
  }

  bill() { return shownBill(this.db, guest().sessionId) }
  share({ body }: Input<ShareInput>) {
    const { sessionId, guestId } = guest()
    if (body.guestId && body.guestId !== guestId) throw wrong('guestId', 'notYou')
    return this.db.transaction(async (tx) => {
      const s = await lockParty(tx, sessionId)
      mustBeOpen(s)
      return addShare(this.db, sessionId, body, s.guests.find((g) => g.id === guestId))
    })
  }
  private async mine(tx: Tx, id: string) {
    const { sessionId, guestId } = guest()
    mustBeOpen(await lockParty(tx, sessionId))
    await lockShares(tx, sessionId)
    const s = await tx.billShare.findFirst({ where: { id, sessionId, guestId }, include: { payments: true } })
    if (!s) throw new DomainError('NOT_FOUND')
    // Paid, or being paid on the phone at this moment.
    if (s.status === 'PAID' || s.payments.some((p) => isPending(p.status) && p.nextCheckAt)) throw new DomainError('SHARE_LOCKED')
    return s
  }
  giveUp({ params }: Input) {
    return this.db.transaction(async (tx) => {
      const s = await this.mine(tx, params['id'] ?? '')
      if (s.status === 'CANCELLED') return
      await dropShares(tx, [s.id])
      await changed(this.db, s.sessionId)
    })
  }
  pay({ params, body }: Input<{ method: PaymentMethod; tipMinor: number }>) {
    return this.db.transaction(async (tx) => {
      const s = await this.mine(tx, params['id'] ?? ''), cash = body.method === 'CASH_AT_TABLE', tipMinor = BigInt(body.tipMinor)
      if (s.status === 'CANCELLED' || !(await stillFree(this.db, s.sessionId, s.id))) throw new DomainError('ITEM_ALREADY_CLAIMED')
      // Another way than before: that payment is not waited for any more.
      await tx.payment.updateMany({ where: { billShareId: s.id, status: 'PENDING' }, data: { status: 'CANCELLED' } })
      await tx.billShare.update({ where: { id: s.id }, data: { status: 'LOCKED', tipMinor, lockedUntil: inMinutes(body.method === 'WHISH' ? SHARE_MINUTES : CASH_MINUTES) } })
      const start = await this.payments.start({ billShareId: s.id }, body.method, s.amountMinor + tipMinor, s.currency)
      if (cash) await this.call(tx, s.sessionId, 'CASH', s.id, null)
      else await tx.serviceRequest.updateMany({ where: { shareId: s.id, status: { not: 'DONE' } }, data: { status: 'DONE', handledAt: new Date() } })
      await changed(this.db, s.sessionId)
      return start
    })
  }
}
for (const [i, part] of [Database, Baskets, Placing, Payments, Live, Limits].entries()) Inject(part)(Tables, undefined, i)
Controller()(Tables)
route(Tables, 'preview', 'GET /tables/{qrToken}')
route(Tables, 'join', 'POST /tables/{qrToken}/join')
route(Tables, 'session', 'GET /table-session')
route(Tables, 'events', 'GET /table-session/events')
route(Tables, 'add', 'POST /table-session/items')
route(Tables, 'edit', 'PATCH /table-session/items/{id}')
route(Tables, 'drop', 'DELETE /table-session/items/{id}')
route(Tables, 'round', 'POST /table-session/rounds', Strict(10))
route(Tables, 'ask', 'POST /table-session/requests', Strict(10))
route(Tables, 'bill', 'GET /table-session/bill')
route(Tables, 'share', 'POST /table-session/shares')
route(Tables, 'giveUp', 'DELETE /table-session/shares/{id}')
route(Tables, 'pay', 'POST /table-session/shares/{id}/pay', Strict(10))
