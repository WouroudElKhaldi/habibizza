import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input } from '../../http.ts'
import { emit } from '../../outbox.ts'
import { wrong } from '../../text.ts'
import { mustBeIn, oneBranch } from '../access/access.ts'
import { staffDish } from '../catalog/menu.ts'
import { PublicUrl } from '../users/users.ts'

type Change = { isAvailable: boolean; branchId: string; resumesAt?: string }

/** What ran out in one branch, and what is back. Guests see it within 5 seconds (AC-13). */
export class Inventory {
  private readonly db: Database
  private readonly files: string
  constructor(db: Database, address: PublicUrl) { this.db = db; this.files = address.url }

  async ingredients({ query }: Input) {
    const branchId = oneBranch('menu.read', query['branchId'] as string | undefined), rows = await this.db.q.ingredient.findMany({ include: { stock: { where: { branchId } } }, orderBy: [{ kind: 'asc' }, { name: 'asc' }] })
    return { items: rows.map((i) => this.shown(i)) }
  }
  private shown({ id, key, name, nameAr, kind, allergens, dietaryTags, stock }: { id: string; key: string; name: string; nameAr: string | null; kind: string; allergens: string[]; dietaryTags: string[]; stock: { isAvailable: boolean; resumesAt: Date | null }[] }) {
    const now = new Date()
    return { id, key, name, nameAr, kind, allergens, dietaryTags, isAvailable: !stock.some((s) => !s.isAvailable && !(s.resumesAt && s.resumesAt <= now)) }
  }
  /** Until when it is gone. Null: until somebody says that it is back. */
  private until({ isAvailable, branchId, resumesAt }: Change) {
    mustBeIn('menu.availability', branchId)
    if (isAvailable || resumesAt === undefined) return null
    const at = new Date(resumesAt)
    if (at <= new Date()) throw wrong('resumesAt', 'future')
    return at
  }
  private async tell(what: 'ingredient' | 'product', id: string, { branchId, isAvailable }: Change, resumesAt: Date | null) {
    await record(this.db, { action: `${what}.${isAvailable ? 'back' : 'finished'}`, entity: what, entityId: id, branchId, changes: { until: resumesAt?.toISOString() ?? null } })
    await emit(this.db, { type: 'menu.availability', about: id, data: { [`${what}Id`]: id, isAvailable }, live: [`branch:${branchId}`] })
  }

  async setIngredient({ params, body }: Input<Change>) {
    const id = params['id'] ?? '', resumesAt = this.until(body), { branchId, isAvailable } = body, data = { isAvailable, resumesAt }
    return this.db.transaction(async (tx) => {
      if (!(await tx.ingredient.count({ where: { id } }))) throw new DomainError('NOT_FOUND')
      await tx.branchIngredientAvailability.upsert({ where: { branchId_ingredientId: { branchId, ingredientId: id } }, create: { branchId, ingredientId: id, ...data }, update: data })
      await this.tell('ingredient', id, body, resumesAt)
      return this.shown(await tx.ingredient.findUniqueOrThrow({ where: { id }, include: { stock: { where: { branchId } } } }))
    })
  }
  async setProduct({ params, body }: Input<Change>) {
    const id = params['id'] ?? '', resumesAt = this.until(body), { branchId, isAvailable } = body, where = { branchId_productId: { branchId, productId: id } }, data = { isAvailable, resumesAt }
    return this.db.transaction(async (tx) => {
      if (!(await tx.product.count({ where: { id, deletedAt: null } }))) throw new DomainError('NOT_FOUND')
      await tx.branchProductAvailability.upsert({ where, create: { branchId, productId: id, ...data }, update: data })
      // It was counted down to nothing. Whoever says "back" has not counted the new ones, so counting stops.
      if (isAvailable) await tx.branchProductAvailability.updateMany({ where: { branchId, productId: id, stockCount: 0 }, data: { stockCount: null } })
      await this.tell('product', id, body, resumesAt)
      return staffDish(tx, this.files, id, branchId)
    })
  }
}
Inject(Database)(Inventory, undefined, 0)
Inject(PublicUrl)(Inventory, undefined, 1)
Controller()(Inventory)
route(Inventory, 'ingredients', 'GET /staff/ingredients')
route(Inventory, 'setIngredient', 'PATCH /staff/ingredients/{id}/availability')
route(Inventory, 'setProduct', 'PATCH /staff/products/{id}/availability')
