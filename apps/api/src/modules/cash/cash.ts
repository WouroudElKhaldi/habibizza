import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { setting } from '../../business.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { CashShift } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import { may } from '../access/access.rules.ts'
import { clean, wrong } from '../../text.ts'
import { branchFilter, me, mustBeIn } from '../access/access.ts'
import { difference, expected, mustName, toCash, toText, type Till } from './cash.rules.ts'

type Written = Record<string, string>

/** Currencies, smallest notes and the newest rate. `rateSince` says when a person last confirmed that rate. */
export async function till(db: Database): Promise<Till & { rate?: string; rateSince?: Date }> {
  const { currency, currencyExponent, cashCurrency } = await db.q.restaurant.findFirstOrThrow(), notes = await setting(db, 'cash.smallestNotes')
  const note = BigInt(notes[currency] ?? 1), rate = cashCurrency ? await db.q.exchangeRate.findFirst({ where: { fromCurrency: currency, toCurrency: cashCurrency, effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: 'desc' } }) : null
  if (!cashCurrency || !rate) return { currency, note }
  return { currency, note, second: { currency: cashCurrency, rate: { rateMicros: BigInt(rate.rate.mul(1_000_000).toFixed(0)), currencyExponent, step: BigInt(notes[cashCurrency] ?? 1) } }, rate: rate.rate.toFixed(), rateSince: rate.effectiveFrom }
}
/** The open drawer of a person, held until the transaction ends: nobody counts it while money goes in or out. */
export async function openDrawer(tx: Tx, userId: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM cash_shifts WHERE cashier_user_id = ${userId}::uuid AND closed_at IS NULL FOR UPDATE`
  return row ? tx.cashShift.findUniqueOrThrow({ where: { id: row.id } }) : undefined
}
async function inside(tx: Tx, s: CashShift) {
  const [payments, refunds, movements] = await Promise.all([
    tx.payment.findMany({ where: { cashShiftId: s.id }, select: { tendered: true, changeGiven: true } }),
    tx.refund.findMany({ where: { cashShiftId: s.id }, select: { cashGiven: true } }),
    tx.cashMovement.findMany({ where: { shiftId: s.id }, select: { type: true, currency: true, amountMinor: true } }),
  ])
  return expected({ openingFloat: toCash(s.openingFloat), payments: payments.map((p) => ({ tendered: toCash(p.tendered), changeGiven: toCash(p.changeGiven) })), refunds: refunds.map((r) => ({ cashGiven: toCash(r.cashGiven) })), movements })
}

export class CashDesk {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** Whoever counts must not know the sum (T-33). Only `audit.read` sees it while the drawer is open. */
  private async shown(s: CashShift) {
    const sees = may(me().access, 'audit.read', s.branchId), should = s.closedAt ? s.expectedCash : sees ? toText(await inside(this.db.q, s)) : null
    return { id: s.id, openedAt: s.openedAt.toISOString(), closedAt: s.closedAt?.toISOString() ?? null, openingFloat: s.openingFloat, expectedCash: should, countedCash: s.countedCash }
  }
  private async currencies() { const { currency, cashCurrency } = await this.db.q.restaurant.findFirstOrThrow(); return cashCurrency ? [currency, cashCurrency] : [currency] }
  private async mine(tx: Tx) { const s = await openDrawer(tx, me().userId); if (!s) throw new DomainError('NO_OPEN_SHIFT'); return s }

  open({ body }: Input<{ branchId: string; openingFloat: Written }>) {
    mustBeIn('cash.shift', body.branchId)
    const { userId } = me(), float = toCash(body.openingFloat)
    return this.db.transaction(async (tx) => {
      mustName(float, await this.currencies(), 'openingFloat')
      // Two taps on two tablets wait for each other here.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
      if (await openDrawer(tx, userId)) throw new DomainError('SHIFT_ALREADY_OPEN')
      // The drawer that was counted last and that nobody took over yet. Two people who open at once get different ones.
      const [before] = await tx.$queryRaw<{ id: string }[]>`
        SELECT s.id FROM cash_shifts s WHERE s.branch_id = ${body.branchId}::uuid AND s.closed_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM cash_shifts n WHERE n.follows_shift_id = s.id)
        ORDER BY s.closed_at DESC LIMIT 1 FOR UPDATE SKIP LOCKED`
      const last = before && await tx.cashShift.findUniqueOrThrow({ where: { id: before.id } })
      const s = await tx.cashShift.create({ data: { id: newId(), branchId: body.branchId, cashierUserId: userId, openingFloat: toText(float), ...(last ? { followsShiftId: last.id, openingExpected: last.countedCash ?? {} } : {}) } })
      await record(this.db, { action: 'cash.opened', entity: 'cash_shift', entityId: s.id, branchId: s.branchId, changes: { float: toText(float), ...(last ? { missing: toText(difference(float, toCash(last.countedCash))) } : {}) } })
      return this.shown(s)
    })
  }
  async current({ query }: Input) {
    const s = await this.db.q.cashShift.findFirst({ where: { cashierUserId: me().userId, closedAt: null } })
    if (!s || (query['branchId'] && query['branchId'] !== s.branchId)) throw new DomainError('NOT_FOUND')
    return this.shown(s)
  }
  /** For whoever watches over the money: every drawer with its difference, newest first. */
  async list({ query }: Input) {
    const branches = branchFilter('audit.read', query['branchId'] as string | undefined), limit = Number(query['limit'] ?? 20), after = query['cursor'] as string | undefined
    if (after && !/^[0-9a-f-]{36}$/.test(after)) throw wrong('cursor', 'format')
    const rows = await this.db.q.cashShift.findMany({ where: { ...(after ? { id: { lt: after } } : {}), ...(branches ? { branchId: { in: branches } } : {}) }, include: { cashier: { select: { id: true, fullName: true } } }, orderBy: { id: 'desc' }, take: limit + 1 }), page = rows.slice(0, limit)
    return { items: await Promise.all(page.map(async (s) => ({ ...(await this.shown(s)), branchId: s.branchId, cashier: { id: s.cashier.id, fullName: s.cashier.fullName ?? '' }, difference: s.closedAt ? toText(difference(toCash(s.countedCash), toCash(s.expectedCash))) : null, previousCount: s.openingExpected }))), nextCursor: rows.length > limit ? page.at(-1)?.id ?? null : null }
  }
  /** Taking out more than there should be is not refused: the refusal would tell the sum. */
  move({ body }: Input<{ type: 'PAY_IN' | 'PAY_OUT' | 'DROP'; amountMinor: number; currency: string; reason: string }>) {
    return this.db.transaction(async (tx) => {
      const s = await this.mine(tx)
      if (!(await this.currencies()).includes(body.currency)) throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'currency', rule: 'currency' }] })
      await tx.cashMovement.create({ data: { id: newId(), shiftId: s.id, type: body.type, amountMinor: BigInt(body.amountMinor), currency: body.currency, reason: clean(body.reason, 'reason') } })
      await record(this.db, { action: 'cash.moved', entity: 'cash_shift', entityId: s.id, branchId: s.branchId, changes: { type: body.type, amountMinor: body.amountMinor, currency: body.currency, reason: clean(body.reason, 'reason') } })
      return this.shown(s)
    })
  }
  close({ body }: Input<{ countedCash: Written; note?: string }>) {
    return this.db.transaction(async (tx) => this.counted(tx, await this.mine(tx), 'cash.closed', body.countedCash, clean(body.note, 'note') || null))
  }
  /** Somebody went home without counting. Until then that person cannot start again, and the next drawer has nothing to compare with. */
  closeFor({ params, body }: Input<{ countedCash: Written; reason: string }>) {
    return this.db.transaction(async (tx) => {
      const id = params['id'] ?? '', reason = clean(body.reason, 'reason')
      if (!reason) throw wrong('reason', 'required')
      await tx.$queryRaw`SELECT id FROM cash_shifts WHERE id = ${id}::uuid FOR UPDATE`
      const s = await tx.cashShift.findUnique({ where: { id } })
      if (!s) throw new DomainError('NOT_FOUND')
      mustBeIn('refunds.approve', s.branchId)
      // The own drawer is counted without knowing the sum, like everybody's (T-33).
      if (s.cashierUserId === me().userId) throw new DomainError('SAME_PERSON')
      if (s.closedAt) throw new DomainError('NO_OPEN_SHIFT')
      return this.counted(tx, s, 'cash.closedFor', body.countedCash, reason)
    })
  }
  private async counted(tx: Tx, s: CashShift, action: string, written: Written, note: string | null) {
    const counted = toCash(written)
    mustName(counted, await this.currencies(), 'countedCash')
    const should = await inside(tx, s), gap = difference(counted, should)
    const done = await tx.cashShift.update({ where: { id: s.id }, data: { closedAt: new Date(), countedCash: toText(counted), expectedCash: toText(should), note } })
    await record(this.db, { action, entity: 'cash_shift', entityId: s.id, branchId: s.branchId, changes: { counted: toText(counted), expected: toText(should), difference: toText(gap), ...(action === 'cash.closedFor' ? { cashierUserId: s.cashierUserId, reason: note } : {}) } })
    // The manager hears it at once instead of reading reports at night.
    if (Object.keys(gap).length) await emit(this.db, { type: 'cash.difference', about: s.id, data: {}, live: [`branch:${s.branchId}`] })
    return this.shown(done)
  }
}
Inject(Database)(CashDesk, undefined, 0)
Controller()(CashDesk)
route(CashDesk, 'open', 'POST /staff/cash-shifts')
route(CashDesk, 'list', 'GET /staff/cash-shifts')
route(CashDesk, 'current', 'GET /staff/cash-shifts/current')
route(CashDesk, 'move', 'POST /staff/cash-shifts/current/movements')
route(CashDesk, 'close', 'POST /staff/cash-shifts/current/close')
route(CashDesk, 'closeFor', 'POST /staff/cash-shifts/{id}/close')
