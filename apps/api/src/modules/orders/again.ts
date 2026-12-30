import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { customer } from '../access/access.ts'
import { Baskets, type ItemInput } from '../cart/baskets.ts'
import { Carts } from '../cart/cart.ts'
import { Promotions } from '../promotions/promotions.ts'
import { nameOfDish, nameOfDishAr } from './view.ts'

const kept = { customizations: true, product: { select: { ingredients: { select: { ingredient: { select: { id: true, name: true } } } } } }, otherHalfProduct: { select: { ingredients: { select: { ingredient: { select: { id: true, name: true } } } } } } } satisfies Prisma.OrderItemInclude
/** The same wish in the words of a basket, or nothing when the menu no longer knows a part of it. */
function wishOf(i: Prisma.OrderItemGetPayload<{ include: typeof kept }>): ItemInput | undefined {
  const inside = [i.product, i.otherHalfProduct].flatMap((p) => p?.ingredients ?? []).map((x) => x.ingredient)
  const removed = i.removedNames.map((name) => inside.find((x) => x.name === name)?.id), choices = i.customizations.map(({ optionId, quantity, portion, intensity }) => ({ optionId: optionId ?? '', quantity, portion, intensity }))
  // Somebody may not be able to eat what they left out. When it cannot be found, the dish is not added at all.
  if (!i.variantId || (i.otherHalfProductName && !i.otherHalfProductId) || removed.includes(undefined) || choices.some((c) => !c.optionId)) return undefined
  return { variantId: i.variantId, otherHalfProductId: i.otherHalfProductId, removedIngredientIds: removed.filter((id) => id !== undefined), choices, quantity: i.quantity, note: i.note ?? undefined }
}
/** `unavailable`: not today. `changed`: not like this any more. */
const why = (e: DomainError) => e.code === 'ITEM_UNAVAILABLE' ? 'unavailable' : JSON.stringify(e.details ?? {}).includes('"tooMany"') ? 'basketFull' : 'changed'

/** Orders the same again. Everything costs what it costs today. */
export class Again {
  private readonly db: Database
  private readonly baskets: Baskets
  private readonly carts: Carts
  constructor(db: Database, baskets: Baskets, promotions: Promotions) { this.db = db; this.baskets = baskets; this.carts = new Carts(db, baskets, promotions) }

  again({ params }: Input) {
    const { userId } = customer()
    return this.db.transaction(async (tx) => {
      const o = await tx.order.findFirst({ where: { id: params['id'] ?? '', userId }, select: { branchId: true, fulfilment: true, items: { where: { adjustments: { none: { type: 'VOID' } } }, orderBy: { position: 'asc' }, include: kept } } })
      if (!o) throw new DomainError('NOT_FOUND')
      // What is in the basket already stays, with its branch.
      let cart = await this.carts.start({ params: {}, query: {}, body: { branchId: o.branchId, fulfilment: o.fulfilment === 'DELIVERY' ? 'DELIVERY' : 'PICKUP' } })
      const skipped: { name: string; nameAr: string | null; reason: string }[] = []
      for (const i of o.items) {
        const wish = wishOf(i), skip = (reason: string) => skipped.push({ name: nameOfDish(i), nameAr: nameOfDishAr(i), reason })
        if (!wish) { skip('changed'); continue }
        try { cart = await this.baskets.add(cart.id, { ...wish, cartVersion: cart.version }) } catch (e) { if (!(e instanceof DomainError)) throw e; skip(why(e)) }
      }
      return { cart, skipped }
    })
  }
}
for (const [i, part] of [Database, Baskets, Promotions].entries()) Inject(part)(Again, undefined, i)
Controller()(Again)
route(Again, 'again', 'POST /orders/{id}/reorder')
