import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Coupon, Prisma, Promotion } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, wrong } from '../../text.ts'
import { hmac, KeyRing } from '../auth/secrets.ts'
import type { Offer } from '../pricing/pricing.rules.ts'

type PromotionInput = Pick<Promotion, 'name' | 'type'> & { value: number; startsAt: string; maxDiscountMinor?: number; minSubtotalMinor?: number; isAutomatic?: boolean; endsAt?: string; isActive?: boolean }
type Code = Coupon & { promotion: Promotion }

const shown = (p: Promotion) => ({
  id: p.id, name: p.name, type: p.type, value: Number(p.value), minSubtotalMinor: Number(p.minSubtotalMinor), isAutomatic: p.isAutomatic, startsAt: p.startsAt, isActive: p.isActive,
  ...(p.maxDiscountMinor === null ? {} : { maxDiscountMinor: Number(p.maxDiscountMinor) }), ...(p.endsAt ? { endsAt: p.endsAt } : {}),
})
/** Orders that really got it. */
const withUse = { _count: { select: { orders: { where: { status: { notIn: ['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'] } } } } } } satisfies Prisma.PromotionInclude
const counted = (p: Prisma.PromotionGetPayload<{ include: typeof withUse }>) => ({ ...shown(p), usedCount: p._count.orders })
const refuse = (reason: string, more: object = {}) => new DomainError('COUPON_INVALID', { reason, ...more })
/** Why a code cannot be used now, or nothing. `used`: how often this person did. */
export const codeProblem = (c: Code, used: number, now: Date) =>
  !c.isActive || !c.promotion.isActive || (c.promotion.endsAt && c.promotion.endsAt <= now) ? 'ended' : c.promotion.startsAt > now ? 'notStarted' : c.maxRedemptions !== null && c.redeemedCount >= c.maxRedemptions ? 'usedUp' : used >= c.maxPerUser ? 'alreadyUsed' : undefined

/** Offers and codes: for the staff, for the basket and for the order. */
export class Promotions {
  private readonly db: Database
  private readonly ring: KeyRing
  constructor(db: Database, ring: KeyRing) { this.db = db; this.ring = ring }

  async list() { return { items: (await this.db.q.promotion.findMany({ include: withUse, orderBy: [{ startsAt: 'desc' }, { id: 'asc' }] })).map(counted) } }
  add({ body }: Input<PromotionInput>) { return this.save(newId(), body, true) }
  edit({ params, body }: Input<PromotionInput>) { return this.save(params['id'] ?? '', body, false) }
  /** The whole offer is sent each time, so an end or a limit that is left out is taken away. */
  private save(id: string, body: PromotionInput, isNew: boolean) {
    const { value, startsAt, endsAt, maxDiscountMinor, minSubtotalMinor = 0, ...rest } = clean(body), from = new Date(startsAt), to = endsAt === undefined ? null : new Date(endsAt)
    if (!rest.name) throw wrong('name', 'required')
    if (rest.type === 'PERCENTAGE' ? value < 1 || value > 10_000 : rest.type === 'FIXED_AMOUNT' ? value < 1 : value !== 0) throw wrong('value', 'range')
    if (to && to <= from) throw wrong('endsAt', 'beforeStart')
    const data = { ...rest, value, startsAt: from, endsAt: to, maxDiscountMinor: maxDiscountMinor ?? null, minSubtotalMinor }
    return this.db.transaction(async (tx) => {
      if (!isNew && !(await tx.promotion.count({ where: { id } }))) throw new DomainError('NOT_FOUND')
      const p = isNew ? await tx.promotion.create({ data: { id, ...data }, include: withUse }) : await tx.promotion.update({ where: { id }, data, include: withUse })
      await record(this.db, { action: isNew ? 'promotion.added' : 'promotion.changed', entity: 'promotion', entityId: id, changes: shown(p) })
      return counted(p)
    })
  }
  /** Newest first. */
  async codes({ params }: Input) {
    const promotionId = params['id'] ?? '', [found, items] = await Promise.all([this.db.q.promotion.count({ where: { id: promotionId } }), this.db.q.coupon.findMany({ where: { promotionId }, select: { code: true, redeemedCount: true, isActive: true, maxRedemptions: true }, orderBy: [{ createdAt: 'desc' }, { code: 'asc' }] })])
    if (!found) throw new DomainError('NOT_FOUND')
    return { items }
  }
  /** Answers with every code of this offer. */
  async addCodes(input: Input<{ codes: string[]; maxRedemptions?: number; maxPerUser?: number }>) {
    const { params, body } = input, promotionId = params['id'] ?? '', codes = [...new Set(body.codes)], { maxRedemptions, maxPerUser } = body
    return this.db.transaction(async (tx) => {
      const p = await tx.promotion.findUnique({ where: { id: promotionId } })
      if (!p) throw new DomainError('NOT_FOUND')
      // Everybody gets it already, so a code would be used up for nothing.
      if (p.isAutomatic) throw wrong('codes', 'automatic')
      const { count } = await tx.coupon.createMany({ data: codes.map((code) => ({ id: newId(), promotionId, code, maxRedemptions, maxPerUser })), skipDuplicates: true })
      if (count < codes.length) throw wrong('codes', 'taken')
      await record(this.db, { action: 'promotion.codes_added', entity: 'promotion', entityId: promotionId, changes: { codes: count } })
      return this.codes(input)
    })
  }

  /** A code that was used is never deleted, only switched off. The limit may not go below what was used already. */
  async editCode(input: Input<{ isActive?: boolean; maxRedemptions?: number | null }>) {
    const promotionId = input.params['id'] ?? '', code = input.params['code'] ?? '', { isActive, maxRedemptions } = input.body
    return this.db.transaction(async (tx) => {
      // Held until the end, so that nobody uses the code in between.
      await tx.$queryRaw`SELECT id FROM coupons WHERE code = ${code} FOR UPDATE`
      const old = await tx.coupon.findFirst({ where: { code, promotionId } })
      if (!old) throw new DomainError('NOT_FOUND')
      if (typeof maxRedemptions === 'number' && maxRedemptions < old.redeemedCount) throw wrong('maxRedemptions', 'belowUsed')
      const now = await tx.coupon.update({ where: { id: old.id }, data: { isActive, maxRedemptions } }), seen = (c: Coupon) => ({ isActive: c.isActive, maxRedemptions: c.maxRedemptions })
      await record(this.db, { action: 'promotion.code_changed', entity: 'promotion', entityId: promotionId, changes: { code, from: seen(old), to: seen(now) } })
      return this.codes(input)
    })
  }

  /** What everybody gets now. */
  automatic(now: Date): Promise<Offer[]> { return this.db.q.promotion.findMany({ where: { isActive: true, isAutomatic: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }) }
  /** How often this person used the code. A guest is known only by the phone number, when ordering. */
  async usedBy(couponId: string, who: { userId?: string | null | undefined; phone?: string | undefined }) {
    const by = [...(who.userId ? [{ userId: who.userId }] : []), ...(who.phone ? [{ contactHash: this.contact(who.phone) }] : [])]
    return by.length ? this.db.q.couponRedemption.count({ where: { couponId, releasedAt: null, OR: by } }) : 0
  }
  private contact(phone: string) { return hmac(this.ring.keys.codes, `coupon ${phone}`).toString('hex') }
  /** A code that somebody typed. */
  async find(code: string, userId: string | undefined, now: Date) {
    const c = await this.db.q.coupon.findUnique({ where: { code: clean(code, 'code').toUpperCase() }, include: { promotion: true } }), problem = c ? codeProblem(c, await this.usedBy(c.id, { userId }), now) : 'unknown'
    if (!c || problem) throw refuse(problem ?? 'unknown')
    return c
  }

  /** Uses the code for an order, inside the transaction that saves it. The row stays locked until then, so the last use goes to one person only. */
  redeem(use: { couponId: string; orderId: string; userId?: string | null; phone: string; discountMinor: bigint }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ id: string }[]>`UPDATE coupons SET redeemed_count = redeemed_count + 1 WHERE id = ${use.couponId}::uuid AND is_active AND (max_redemptions IS NULL OR redeemed_count < max_redemptions) RETURNING id`
      if (!row) throw refuse('usedUp')
      const c = await tx.coupon.findUniqueOrThrow({ where: { id: use.couponId }, include: { promotion: true } })
      // Counted without the use above.
      const problem = codeProblem({ ...c, redeemedCount: c.redeemedCount - 1 }, await this.usedBy(c.id, use), new Date())
      if (problem) throw refuse(problem)
      await tx.couponRedemption.create({ data: { id: newId(), couponId: c.id, orderId: use.orderId, userId: use.userId ?? null, contactHash: this.contact(use.phone), discountMinor: use.discountMinor } })
    })
  }
  /** After a cancelled or refused order the code may be used again. Twice does no harm. */
  giveBack(orderId: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ coupon_id: string }[]>`UPDATE coupon_redemptions SET released_at = now() WHERE order_id = ${orderId}::uuid AND released_at IS NULL RETURNING coupon_id`
      if (row) await tx.coupon.update({ where: { id: row.coupon_id }, data: { redeemedCount: { decrement: 1 } } })
    })
  }
}
for (const [i, part] of [Database, KeyRing].entries()) Inject(part)(Promotions, undefined, i)
Controller()(Promotions)
route(Promotions, 'list', 'GET /staff/promotions')
route(Promotions, 'add', 'POST /staff/promotions')
route(Promotions, 'edit', 'PATCH /staff/promotions/{id}')
route(Promotions, 'codes', 'GET /staff/promotions/{id}/coupons')
route(Promotions, 'addCodes', 'POST /staff/promotions/{id}/coupons')
route(Promotions, 'editCode', 'PATCH /staff/promotions/{id}/coupons/{code}')
