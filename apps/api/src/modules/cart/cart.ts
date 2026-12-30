import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { FulfilmentType } from '../../generated/prisma/client.ts'
import { context, route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Strict } from '../../limits.ts'
import { wrong } from '../../text.ts'
import { customer } from '../access/access.ts'
import { newToken, sha256 } from '../auth/secrets.ts'
import { Promotions } from '../promotions/promotions.ts'
import { alive, Baskets, type ItemChange, type ItemInput } from './baskets.ts'

type Start = { branchId: string; fulfilment: 'DELIVERY' | 'PICKUP' }

/** The basket of a customer, or of a guest who shows the token of theirs. */
export class Carts {
  private readonly db: Database
  private readonly baskets: Baskets
  private readonly promotions: Promotions
  constructor(db: Database, baskets: Baskets, promotions: Promotions) { this.db = db; this.baskets = baskets; this.promotions = promotions }

  private async mine(tx: Tx = this.db.q) {
    const { userId, guestCartId } = context() ?? {}
    // Without either, `undefined` would find the basket of anybody.
    if (!userId && !guestCartId) return undefined
    return tx.cart.findFirst({ where: { ...alive(), ...(userId ? { userId } : { id: guestCartId ?? '', userId: null }) } })
  }
  private async need() {
    const c = await this.mine()
    if (!c) throw new DomainError('NOT_FOUND')
    return c.id
  }
  private async mayBe(tx: Tx, { branchId, fulfilment }: { branchId: string; fulfilment: FulfilmentType }) {
    const b = await tx.branch.findFirst({ where: { id: branchId, isActive: true } })
    if (!b) throw wrong('branchId', 'unknown')
    if (!(fulfilment === 'DELIVERY' ? b.acceptsDelivery : b.acceptsPickup)) throw wrong('fulfilment', 'notHere')
  }
  /** Two phones of one customer can do this at once: only one basket is made. */
  private async startFor(tx: Tx, userId: string, start: Start) {
    await tx.cart.updateMany({ where: { userId, status: 'ACTIVE', NOT: alive() }, data: { status: 'ABANDONED' } })
    await tx.cart.createMany({ data: [{ id: newId(), userId, ...start }], skipDuplicates: true })
    return tx.cart.findFirstOrThrow({ where: { userId, status: 'ACTIVE' } })
  }

  async start({ body: { branchId, fulfilment } }: Input<Start>) {
    const old = await this.mine(), { userId } = context() ?? {}
    if (old) return this.baskets.shown(old.id)
    return this.db.transaction(async (tx) => {
      await this.mayBe(tx, { branchId, fulfilment })
      if (userId) return this.baskets.shown((await this.startFor(tx, userId, { branchId, fulfilment })).id)
      const id = newId(), guestToken = newToken()
      await tx.cart.create({ data: { id, guestTokenHash: sha256(guestToken), branchId, fulfilment } })
      return { ...(await this.baskets.shown(id)), guestToken }
    })
  }
  async read() { return this.baskets.shown(await this.need()) }
  async edit({ body: { cartVersion, ...b } }: Input<Partial<Start> & { cartVersion: number; tipMinor?: number }>) {
    const id = await this.need()
    return this.baskets.change(id, cartVersion, async (tx, cart) => {
      if (b.branchId || b.fulfilment) await this.mayBe(tx, { branchId: b.branchId ?? cart.branchId, fulfilment: b.fulfilment ?? cart.fulfilment })
      await tx.cart.update({ where: { id }, data: b })
    })
  }
  async add({ body }: Input<ItemInput & { cartVersion: number }>) { return this.baskets.add(await this.need(), body) }
  async editItem({ params, body }: Input<ItemChange>) { return this.baskets.edit(await this.need(), params['id'] ?? '', body) }
  async drop({ params, query }: Input) { return this.baskets.drop(await this.need(), params['id'] ?? '', Number(query['cartVersion'])) }

  async useCode({ body }: Input<{ code: string }>) {
    const id = await this.need(), coupon = await this.promotions.find(body.code, context()?.userId, new Date())
    return this.baskets.change(id, undefined, async (tx) => {
      const { quote } = await this.baskets.priced(id), needMinor = coupon.promotion.minSubtotalMinor - quote.subtotalMinor
      if (needMinor > 0n) throw new DomainError('COUPON_INVALID', { reason: 'minimum', needMinor: Number(needMinor) })
      await tx.cart.update({ where: { id }, data: { couponId: coupon.id } })
    })
  }
  async dropCode() { const id = await this.need(); return this.baskets.change(id, undefined, (tx) => tx.cart.update({ where: { id }, data: { couponId: null } })) }

  /** After sign-in. The branch and the way to get the food that the guest chose last win (BR-22). */
  merge({ body }: Input<{ guestToken: string }>) {
    const { userId } = customer()
    return this.db.transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM carts WHERE guest_token_hash = ${sha256(body.guestToken)} AND status = 'ACTIVE' FOR UPDATE`, guest = locked && await tx.cart.findFirst({ where: { id: locked.id, ...alive() } })
      if (!guest) {
        // Merged before, or too old: nothing to add.
        const own = await this.mine(tx)
        if (!own) throw wrong('guestToken', 'unknown')
        return this.baskets.shown(own.id)
      }
      const own = await this.startFor(tx, userId, { branchId: guest.branchId, fulfilment: guest.fulfilment === 'PICKUP' ? 'PICKUP' : 'DELIVERY' })
      return this.baskets.change(own.id, undefined, async () => {
        await this.baskets.pour(tx, guest.id, own.id)
        await tx.cart.update({ where: { id: guest.id }, data: { status: 'MERGED' } })
        await tx.cart.update({ where: { id: own.id }, data: { branchId: guest.branchId, fulfilment: guest.fulfilment, couponId: guest.couponId ?? own.couponId, ...(guest.tipMinor ? { tipMinor: guest.tipMinor } : {}) } })
      })
    })
  }
}
for (const [i, part] of [Database, Baskets, Promotions].entries()) Inject(part)(Carts, undefined, i)
Controller()(Carts)
route(Carts, 'start', 'POST /carts', Strict(60))
route(Carts, 'read', 'GET /carts/current')
route(Carts, 'edit', 'PATCH /carts/current')
route(Carts, 'add', 'POST /carts/current/items')
route(Carts, 'editItem', 'PATCH /carts/current/items/{id}')
route(Carts, 'drop', 'DELETE /carts/current/items/{id}')
// Few tries, so that nobody finds codes by guessing.
route(Carts, 'useCode', 'PUT /carts/current/coupon', Strict(10))
route(Carts, 'dropCode', 'DELETE /carts/current/coupon')
route(Carts, 'merge', 'POST /carts/merge')
