import { createHash } from 'node:crypto'
import { Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { FulfilmentType, Prisma } from '../../generated/prisma/client.ts'
import { newId } from '../../ids.ts'
import { clean, orNothing, wrong } from '../../text.ts'
import { reachOf, withZones } from '../branches/branches.ts'
import type { Place } from '../branches/branches.rules.ts'
import { deliveryOf, feeOf } from '../branches/zones.rules.ts'
import { cost, tidy, type Asked } from '../catalog/made.ts'
import { readMenu } from '../catalog/menu.ts'
import { lineTotal, quote, type Offer } from '../pricing/pricing.rules.ts'
import { codeProblem, Promotions } from '../promotions/promotions.ts'

// One basket for everybody: customers, guests, a table, and an order typed by the staff. It keeps choices, never prices (BR-24).

export type ItemInput = Asked & { quantity: number; note?: string | undefined }
export type ItemChange = Partial<Omit<ItemInput, 'variantId'>> & { variantId?: string; cartVersion: number }
/** `known`: how a line of a saved basket is shown when the dish has left the menu. Without it such a line is refused. */
type Wanted = ItemInput & { id?: string; tableGuestId?: string | null; guestName?: string | null; known?: Known }
type Known = { productId: string; productName: string; productNameAr: string | null; variantName: string; variantNameAr: string | null; priceMinor: bigint; choices: Pick<LineChoice, 'optionId' | 'optionName' | 'optionNameAr' | 'groupName' | 'groupNameAr'>[] }
type LineChoice = { optionId: string; groupName: string; groupNameAr: string | null; optionName: string; optionNameAr: string | null; priceDeltaMinor: bigint; quantity: number; portion: 'WHOLE' | 'LEFT' | 'RIGHT'; intensity: 'LIGHT' | 'NORMAL' | 'EXTRA' }
export type Line = Awaited<ReturnType<Baskets['lines']>>[number]

const MOST_LINES = 50, MOST = 20
/** Baskets that nobody touched for this long are over (BR-23). */
const DAYS = 30, since = (now: Date) => new Date(now.getTime() - DAYS * 86_400_000)
export const alive = (now = new Date()) => ({ status: 'ACTIVE', OR: [{ tableSessionId: { not: null } }, { updatedAt: { gt: since(now) } }] }) satisfies Prisma.CartWhereInput
/** For the worker: takes away the baskets that are over, some at a time. Never one that became an order, and never one of a table that is still open. Says whether there may be more. */
export async function dropOld(db: Database, now = new Date(), most = 500) {
  const over = { status: { in: ['ACTIVE', 'MERGED', 'ABANDONED'] }, updatedAt: { lte: since(now) }, order: null, OR: [{ tableSessionId: null }, { tableSession: { closedAt: { not: null } } }] } satisfies Prisma.CartWhereInput
  const found = await db.apart.cart.findMany({ where: over, select: { id: true }, orderBy: { updatedAt: 'asc' }, take: most })
  // Asked once more: somebody may have used it since it was found.
  if (found.length) await db.apart.cart.deleteMany({ where: { id: { in: found.map((c) => c.id) }, ...over } })
  return found.length === most
}

const inside = {
  branch: { include: { ...withZones, restaurant: true } }, coupon: { include: { promotion: true } }, user: { select: { addresses: { where: { isDefault: true, deletedAt: null } } } },
  items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { product: true, variant: true, tableGuest: { select: { displayName: true } }, customizations: { include: { option: { include: { group: true } } } } } },
} satisfies Prisma.CartInclude
type Item = Prisma.CartGetPayload<{ include: typeof inside }>['items'][number]
const wantedOf = (i: Item): Wanted => ({
  id: i.id, variantId: i.variantId, otherHalfProductId: i.otherHalfProductId, removedIngredientIds: i.removedIngredientIds, choices: i.customizations, quantity: i.quantity, note: i.note ?? undefined, tableGuestId: i.tableGuestId, guestName: i.tableGuest?.displayName ?? null,
  known: {
    productId: i.productId, productName: i.product.name, productNameAr: i.product.nameAr, variantName: i.variant.name, variantNameAr: i.variant.nameAr, priceMinor: i.variant.priceMinor,
    choices: i.customizations.map(({ option: o }) => ({ optionId: o.id, optionName: o.name, optionNameAr: o.nameAr, groupName: o.group.name, groupNameAr: o.group.nameAr })),
  },
})
/** Same value: the same line (BR-20). */
function keyOf(productId: string, w: Wanted) {
  const { choices, removedIngredientIds } = tidy(w)
  return createHash('sha256').update(JSON.stringify([w.tableGuestId ?? null, productId, w.otherHalfProductId ?? null, w.variantId, removedIngredientIds, choices.map((c) => [c.optionId, c.quantity, c.portion, c.intensity]), w.note ?? null])).digest('hex')
}
type Priced = Pick<Line, 'unitPriceMinor' | 'quantity'>
export type Terms = { branch: Parameters<typeof reachOf>[0] & { restaurant: { taxRateBps: number; pricesIncludeTax: boolean; serviceChargeBps: number } }; fulfilment: FulfilmentType; tipMinor?: bigint; code?: Offer | undefined; to?: Place | undefined }

export class Baskets {
  private readonly db: Database
  private readonly promotions: Promotions
  constructor(db: Database, promotions: Promotions) { this.db = db; this.promotions = promotions }

  /** Every line with the price of this moment, named like the columns of an order line. */
  async lines(branchId: string, wanted: readonly Wanted[], now = new Date()) {
    // Only these dishes, so that a basket does not read the whole menu. The second half has its own row.
    const menu = await readMenu(this.db.q, branchId, now, { where: { OR: [{ variants: { some: { id: { in: wanted.map((w) => w.variantId) } } } }, { id: { in: wanted.flatMap((w) => w.otherHalfProductId ?? []) } }] } })
    const groups = [...menu.groups.values()].flatMap(({ row }) => row.options.map((o) => ({ id: o.id, optionName: o.name, optionNameAr: o.nameAr, groupName: row.name, groupNameAr: row.nameAr })))
    return wanted.map((w) => {
      const base = { id: w.id, variantId: w.variantId, otherHalfProductId: w.otherHalfProductId ?? null, quantity: w.quantity, note: w.note ?? null, tableGuestId: w.tableGuestId ?? null, guestName: w.guestName ?? null, removedIngredientIds: [...(w.removedIngredientIds ?? [])] }
      try {
        const c = cost(menu, w), { row: p } = c.dish, removed = base.removedIngredientIds.map((id) => [c.dish, c.other].flatMap((d) => d?.row.ingredients ?? []).find((x) => x.ingredientId === id)?.ingredient)
        return {
          ...base, productId: p.id, kind: p.kind, productName: p.name, productNameAr: p.nameAr, variantName: c.size.name, variantNameAr: c.size.nameAr, otherHalfProductName: c.other?.row.name ?? null, otherHalfProductNameAr: c.other?.row.nameAr ?? null,
          removedNames: removed.map((i) => i?.name ?? ''), removedNamesAr: removed.map((i) => i?.nameAr ?? i?.name ?? ''), allergens: c.allergens, isHalal: c.isHalal, containsHaram: c.containsHaram, imageKey: p.images.find((i) => i.layer === 'THUMBNAIL')?.storageKey ?? null,
          basePriceMinor: c.basePriceMinor, unitPriceMinor: c.unitPriceMinor, lineTotalMinor: lineTotal({ unitPriceMinor: c.unitPriceMinor, quantity: w.quantity }), isAvailable: c.isAvailable, missing: c.missing,
          choices: c.wish.choices.map((x, i): LineChoice => { const o = groups.find((g) => g.id === x.optionId); return { ...x, optionName: o?.optionName ?? '', optionNameAr: o?.optionNameAr ?? null, groupName: o?.groupName ?? '', groupNameAr: o?.groupNameAr ?? null, priceDeltaMinor: c.extras[i]?.priceMinor ?? 0n } }),
        }
      } catch (e) {
        const { known } = w
        if (!(e instanceof DomainError) || !known) throw e
        // It cannot be made like this any more. The guest still sees what it was, and has to take it out.
        const { choices, priceMinor, ...names } = known
        return {
          ...base, ...names, kind: null, otherHalfProductName: null, otherHalfProductNameAr: null, removedIngredientIds: [], removedNames: [], removedNamesAr: [], allergens: [], isHalal: false, containsHaram: [], imageKey: null,
          basePriceMinor: priceMinor, unitPriceMinor: priceMinor, lineTotalMinor: lineTotal({ unitPriceMinor: priceMinor, quantity: w.quantity }), isAvailable: false, missing: [{ name: names.productName, nameAr: names.productNameAr }],
          choices: tidy(w).choices.map((x): LineChoice => ({ ...x, optionName: '', optionNameAr: null, groupName: '', groupNameAr: null, ...choices.find((o) => o.optionId === x.optionId), priceDeltaMinor: 0n })),
        }
      }
    })
  }
  /** The whole sum with everything that is on offer now. `delivery` is missing when the branch does not go to this place. */
  async sum(lines: readonly Priced[], t: Terms, now = new Date()) {
    const subtotal = lines.reduce((all, l) => all + lineTotal(l), 0n), { restaurant: r } = t.branch, delivery = t.fulfilment === 'DELIVERY' ? deliveryOf(reachOf(t.branch), t.to) : undefined
    return { delivery, quote: quote(lines, { fulfilment: t.fulfilment, deliveryFeeMinor: feeOf(delivery, subtotal), serviceChargeBps: r.serviceChargeBps, taxBps: r.taxRateBps, pricesIncludeTax: r.pricesIncludeTax, tipMinor: t.tipMinor ?? 0n, code: t.code, automatic: await this.promotions.automatic(now) }) }
  }

  /** A saved basket with the prices of now. Without `to`, a delivery counts to the customer's own address when the branch goes there. */
  async priced(cartId: string, to?: Place) {
    const now = new Date(), cart = await this.db.q.cart.findUniqueOrThrow({ where: { id: cartId }, include: inside }), { branch, coupon, items } = cart
    const home = cart.user?.addresses[0], own = home && { latitude: Number(home.latitude), longitude: Number(home.longitude) }
    const [lines, used] = await Promise.all([this.lines(branch.id, items.map(wantedOf), now), coupon ? this.promotions.usedBy(coupon.id, { userId: cart.userId }) : 0]), problem = coupon ? codeProblem(coupon, used, now) : undefined
    const total = await this.sum(lines, { branch, fulfilment: cart.fulfilment, tipMinor: cart.tipMinor, code: problem ? undefined : coupon?.promotion, to: to ?? (own && deliveryOf(reachOf(branch), own) ? own : undefined) }, now)
    return { cart, branch, lines, codeProblem: problem, ...total }
  }
  /** The basket in the words of openapi.yaml. */
  async shown(cartId: string) {
    const { cart, lines, quote: { offers: _, ...q }, branch } = await this.priced(cartId)
    return {
      id: cart.id, version: cart.version, branchId: cart.branchId, fulfilment: cart.fulfilment, couponCode: cart.coupon?.code ?? null,
      quote: { ...(Object.fromEntries(Object.entries(q).map(([k, v]) => [k, Number(v)])) as Record<keyof typeof q, number>), currency: branch.restaurant.currency },
      items: lines.map((l) => ({
        id: l.id, productId: l.productId, variantId: l.variantId, name: l.productName, nameAr: l.productNameAr, variantName: l.variantName, variantNameAr: l.variantNameAr, otherHalfProductId: l.otherHalfProductId, otherHalfName: l.otherHalfProductName, otherHalfNameAr: l.otherHalfProductNameAr, quantity: l.quantity,
        unitPriceMinor: Number(l.unitPriceMinor), lineTotalMinor: Number(l.lineTotalMinor), isAvailable: l.isAvailable, missing: l.missing, note: l.note, guestId: l.tableGuestId, guestName: l.guestName, isHalal: l.isHalal, containsHaram: l.containsHaram,
        removedIngredientIds: l.removedIngredientIds, removed: l.removedNames, removedAr: l.removedNamesAr,
        choices: l.choices.map((c) => ({ optionId: c.optionId, name: c.optionName, nameAr: c.optionNameAr, portion: c.portion, intensity: c.intensity, quantity: c.quantity, priceDeltaMinor: Number(c.priceDeltaMinor) })),
      })),
    }
  }

  /** One change at a time. On top of an old version it is refused, together with the basket as it is now (BR-21). Without a version only what does not depend on the lines may change. */
  change(cartId: string, version: number | undefined, work: (tx: Tx, cart: { branchId: string; fulfilment: FulfilmentType }) => Promise<unknown>) {
    return this.db.transaction(async (tx) => {
      const cart = await this.locked(tx, cartId, version)
      await work(tx, cart)
      await tx.cart.update({ where: { id: cartId }, data: { version: { increment: 1 } } })
      return this.shown(cartId)
    })
  }
  private async locked(tx: Tx, cartId: string, version: number | undefined) {
    await tx.$queryRaw`SELECT id FROM carts WHERE id = ${cartId}::uuid FOR UPDATE`
    const cart = await tx.cart.findFirst({ where: { id: cartId, status: 'ACTIVE' } })
    if (!cart) throw new DomainError('NOT_FOUND')
    if (version !== undefined && version !== cart.version) throw new DomainError('CART_VERSION_CONFLICT', { cart: await this.shown(cartId) })
    return cart
  }
  /** `guestId`: who adds it at a shared table. */
  add(cartId: string, { cartVersion, ...input }: ItemInput & { cartVersion: number }, guestId: string | null = null) {
    return this.change(cartId, cartVersion, async (tx, { branchId }) => {
      const wanted: Wanted = { ...input, note: clean(input.note, 'note') || undefined, tableGuestId: guestId }, [line] = await this.lines(branchId, [wanted])
      if (!line?.isAvailable) throw new DomainError('ITEM_UNAVAILABLE', { missing: line?.missing ?? [] })
      const configurationKey = keyOf(line.productId, wanted), same = await tx.cartItem.findUnique({ where: { cartId_configurationKey: { cartId, configurationKey } } })
      if (same) { await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(MOST, same.quantity + input.quantity) } }); return }
      if (await tx.cartItem.count({ where: { cartId } }) >= MOST_LINES) throw wrong('items', 'tooMany')
      const { choices, removedIngredientIds } = tidy(wanted)
      await tx.cartItem.create({ data: { id: newId(), cartId, productId: line.productId, variantId: input.variantId, otherHalfProductId: input.otherHalfProductId ?? null, removedIngredientIds, quantity: input.quantity, note: wanted.note ?? null, tableGuestId: guestId, configurationKey, customizations: { create: choices } } })
    })
  }
  /** What is left out stays as it is. At a table everybody changes only their own dishes. */
  edit(cartId: string, itemId: string, { cartVersion, ...input }: ItemChange, guestId: string | null = null) {
    return this.change(cartId, cartVersion, async (tx, { branchId }) => {
      const old = await this.item(tx, cartId, itemId, guestId), { quantity = old.quantity, ...other } = input
      // Also possible for a dish that ran out.
      if (!Object.keys(other).length) { await tx.cartItem.update({ where: { id: itemId }, data: { quantity } }); return }
      const { known: _, ...before } = wantedOf(old), wanted: Wanted = { ...before, ...other, quantity, ...(other.note === undefined ? {} : { note: orNothing(clean(other.note, 'note')) ?? undefined }) }, [line] = await this.lines(branchId, [wanted])
      if (line?.productId !== old.productId) throw wrong('variantId', 'otherDish')
      if (!line.isAvailable) throw new DomainError('ITEM_UNAVAILABLE', { missing: line.missing })
      const configurationKey = keyOf(old.productId, wanted), twin = await tx.cartItem.findFirst({ where: { cartId, configurationKey, id: { not: itemId } } }), { choices, removedIngredientIds } = tidy(wanted)
      // Now the same as another line: both become this one.
      if (twin) await tx.cartItem.delete({ where: { id: twin.id } })
      await tx.cartItem.update({ where: { id: itemId }, data: { variantId: wanted.variantId, otherHalfProductId: wanted.otherHalfProductId ?? null, removedIngredientIds, note: wanted.note ?? null, configurationKey, quantity: Math.min(MOST, quantity + (twin?.quantity ?? 0)), customizations: { deleteMany: {}, create: choices } } })
    })
  }
  drop(cartId: string, itemId: string, version: number, guestId: string | null = null) {
    return this.change(cartId, version, async (tx) => { await this.item(tx, cartId, itemId, guestId); await tx.cartItem.delete({ where: { id: itemId } }) })
  }
  private async item(tx: Tx, cartId: string, id: string, guestId: string | null) {
    const found = await tx.cartItem.findFirst({ where: { id, cartId }, include: inside.items.include })
    if (!found) throw new DomainError('NOT_FOUND')
    if (found.tableGuestId !== guestId) throw new DomainError('FORBIDDEN')
    return found
  }
  /** Puts the lines of one basket into another: same lines add up, nothing else is lost (BR-22). */
  async pour(tx: Tx, from: string, into: string) {
    const [lines, mine] = await Promise.all([from, into].map((cartId) => tx.cartItem.findMany({ where: { cartId } })))
    for (const l of lines ?? []) {
      const same = mine?.find((m) => m.configurationKey === l.configurationKey)
      if (same) { await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(MOST, same.quantity + l.quantity) } }); await tx.cartItem.delete({ where: { id: l.id } }) } else await tx.cartItem.update({ where: { id: l.id }, data: { cartId: into } })
    }
  }

  /**
   * For placing an order, inside its transaction: the basket is locked, priced again and complete, or refused with the reason.
   * Left to the order: opening hours, the way to pay, the total the guest saw, and using up the code with `promotions.redeem`.
   */
  async forOrder(cartId: string, version: number, to?: Place) {
    if (!this.db.inTransaction) throw new Error('An order takes its basket inside a transaction')
    await this.locked(this.db.q, cartId, version)
    const b = await this.priced(cartId, to), gone = b.lines.filter((l) => !l.isAvailable)
    if (!b.lines.length) throw new DomainError('CART_EMPTY')
    if (gone.length) throw new DomainError('ITEM_UNAVAILABLE', { items: gone.map((l) => ({ id: l.id, guestId: l.tableGuestId, missing: l.missing })) })
    if (b.codeProblem) throw new DomainError('COUPON_INVALID', { reason: b.codeProblem })
    if (b.cart.fulfilment === 'DELIVERY') {
      if (!b.delivery || !to) throw new DomainError('OUT_OF_ZONE')
      if (b.quote.subtotalMinor < b.delivery.minOrderMinor) throw new DomainError('BELOW_MINIMUM', { minOrderMinor: Number(b.delivery.minOrderMinor) })
    }
    return b
  }
}
for (const [i, part] of [Database, Promotions].entries()) Inject(part)(Baskets, undefined, i)
