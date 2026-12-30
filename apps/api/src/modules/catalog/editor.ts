import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Portion, ProductKind } from '../../generated/prisma/enums.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, orNothing, wrong } from '../../text.ts'
import { me, oneBranch } from '../access/access.ts'
import { may } from '../access/access.rules.ts'
import { PublicUrl } from '../users/users.ts'
import { cataloguePizzas, importPizzas, slugOf } from './catalogue.ts'
import { answersOf, readMenu, staffDish, staffDishes } from './menu.ts'
import { fromCursor, toCursor } from './pages.ts'

type ProductInput = {
  name: string; nameAr?: string; description: string; descriptionAr?: string; kind: ProductKind; categoryIds?: string[]; ingredientTags?: string[]; badge?: string; badgeAr?: string; popularOptionIds?: string[]; updatedAt?: string; styleKey?: string; spiceLevel?: number; caloriesKcal?: number
  allergens?: string[]; dietaryTags?: string[]; stationId?: string; allowsHalves?: boolean; isActive?: boolean; isFeatured?: boolean; ingredients?: { ingredientId: string; isRequired?: boolean; isRemovable?: boolean; portion?: Portion }[]
}
type Size = { id?: string; code: string; name: string; nameAr?: string; sizeLabel?: string; priceMinor: number; visualScale: number; isDefault: boolean }
type CategoryInput = { name: string; nameAr?: string; iconKey?: string; isActive?: boolean; sortOrder?: number }
type OptionInput = { id?: string; name: string; nameAr?: string; priceDeltaMinor: number; maxQuantity?: number; ingredientId?: string; isDefault?: boolean }
type GroupInput = { name: string; nameAr?: string; display: 'single' | 'multiple' | 'removal'; allowsHalves?: boolean; options: OptionInput[] }

const twice = (list: unknown[]) => new Set(list).size < list.length
/** A free address name. A name that is only Arabic gets a part of its id. */
async function freeKey(name: string, id: string, max: number, taken: (key: string) => Promise<number>) {
  const first = slugOf(name).slice(0, max - 4) || id.slice(-12)
  for (let n = 1; ; n++) { const key = n === 1 ? first : `${first}-${n}`; if (!(await taken(key))) return key }
}

/** The menu is one for all branches, and it is changed here. Only `menu.price` changes what something costs. */
export class MenuEditor {
  private readonly db: Database
  private readonly files: string
  constructor(db: Database, address: PublicUrl) { this.db = db; this.files = address.url }

  /** One change of the menu after the other, so that two people never pick the same address name or limits that no longer fit. */
  private change<T>(work: (tx: Tx) => Promise<T>) { return this.db.transaction(async (tx) => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('menu', 0))`; return work(tx) }) }
  private log(action: string, entity: string, entityId: string, changes = {}) { return record(this.db, { action, entity, entityId, changes }) }

  async list({ query }: Input) {
    const { cursor, limit = 20, archived = false } = query as { cursor?: string; limit?: number; archived?: boolean }, branchId = oneBranch('menu.read', query['branchId'] as string | undefined)
    const [, sort, id] = cursor === undefined ? [] : fromCursor(cursor), found = await staffDishes(this.db.q, this.files, branchId, { ...(archived ? { deletedAt: { not: null } } : {}), ...(sort === undefined ? {} : { OR: [{ sortOrder: { gt: sort } }, { sortOrder: sort, id: { gt: id } }] }) }, limit + 1)
    const page = found.slice(0, limit), last = page.at(-1)
    return { items: page.map(({ sortOrder: _, ...d }) => d), nextCursor: last && found.length > limit ? toCursor([0, last.sortOrder, last.product.card.id]) : null }
  }

  private async fields(tx: Tx, b: ProductInput, id: string) {
    if (!b.name) throw wrong('name', 'required')
    const { categoryIds, ingredients, updatedAt: _, ...rest } = b, popular = b.popularOptionIds ?? []
    if (twice(popular) || (await tx.customizationOption.count({ where: { id: { in: popular } } })) < popular.length) throw wrong('popularOptionIds', 'unknown')
    if (categoryIds && (twice(categoryIds) || (await tx.category.count({ where: { id: { in: categoryIds } } })) < categoryIds.length)) throw wrong('categoryIds', 'unknown')
    if (b.stationId && !(await tx.kitchenStation.count({ where: { id: b.stationId } }))) throw wrong('stationId', 'unknown')
    const ids = ingredients?.map((i) => i.ingredientId) ?? []
    if (twice(ids) || (await tx.ingredient.count({ where: { id: { in: ids } } })) < ids.length) throw wrong('ingredients', 'unknown')
    // What the screen does not send stays: whether it is needed, and whether it may be left out.
    const before = new Map(ingredients ? (await tx.productIngredient.findMany({ where: { productId: id } })).map((i) => [i.ingredientId, i]) : [])
    return {
      row: { ...rest, nameAr: orNothing(b.nameAr), descriptionAr: orNothing(b.descriptionAr), badge: orNothing(b.badge), badgeAr: orNothing(b.badgeAr), styleKey: orNothing(b.styleKey) },
      categories: categoryIds?.map((categoryId) => ({ categoryId })),
      ingredients: ingredients?.map(({ ingredientId, isRequired, isRemovable, portion = 'WHOLE' }) => { const old = before.get(ingredientId); return { ingredientId, isRequired: isRequired ?? old?.isRequired ?? true, isRemovable: isRemovable ?? old?.isRemovable ?? true, portion } }),
    }
  }
  /** It has no price yet, so guests do not see it before somebody with `menu.price` gives it one (UC-09). */
  async add({ body }: Input<ProductInput>) {
    const b = clean(body), id = newId()
    return this.change(async (tx) => {
      const { row, categories = [], ingredients = [] } = await this.fields(tx, b, id), last = await tx.product.aggregate({ _max: { sortOrder: true } })
      await tx.product.create({ data: { ...row, id, slug: await freeKey(b.name, id, 80, (slug) => tx.product.count({ where: { slug } })), isActive: b.isActive ?? false, dietaryTags: b.dietaryTags ?? [], ingredientTags: b.ingredientTags ?? [], allergens: b.allergens ?? [], sortOrder: (last._max.sortOrder ?? 0) + 1, categories: { create: categories }, ingredients: { create: ingredients } } })
      await this.log('product.added', 'product', id, { product: b.name })
      return staffDish(tx, this.files, id)
    })
  }
  async edit({ params, body }: Input<ProductInput>) {
    const b = clean(body), id = params['id'] ?? ''
    return this.change(async (tx) => {
      const old = await tx.product.findFirst({ where: { id, deletedAt: null } })
      if (!old) throw new DomainError('NOT_FOUND')
      // Somebody else was quicker: what they wrote must not disappear unseen.
      if (b.updatedAt !== undefined && new Date(b.updatedAt).getTime() !== old.updatedAt.getTime()) throw new DomainError('VERSION_CONFLICT', { updatedAt: old.updatedAt })
      const { row, categories, ingredients } = await this.fields(tx, b, id)
      await tx.product.update({ where: { id }, data: { ...row, ...(categories ? { categories: { deleteMany: {}, create: categories } } : {}), ...(ingredients ? { ingredients: { deleteMany: {}, create: ingredients } } : {}) } })
      const changed = Object.entries(row).filter(([k, v]) => v !== undefined && JSON.stringify(v) !== JSON.stringify(old[k as keyof typeof old])).map(([k]) => k)
      await this.log('product.changed', 'product', id, { product: b.name, changed: [...changed, ...(categories ? ['categories'] : []), ...(ingredients ? ['ingredients'] : [])], ...(b.isActive === undefined || b.isActive === old.isActive ? {} : { isActive: { from: old.isActive, to: b.isActive } }) })
      return staffDish(tx, this.files, id)
    })
  }
  /** Old orders keep it, so it is only put away. */
  async archive({ params }: Input) {
    const id = params['id'] ?? ''
    await this.change(async (tx) => {
      const { count } = await tx.product.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), isActive: false } })
      if (!count) throw new DomainError('NOT_FOUND')
      await this.log('product.archived', 'product', id)
    })
  }
  /** It comes back switched off: its price may be old, and nobody should sell it by accident. Its address name was kept for it. */
  async restore({ params }: Input) {
    const id = params['id'] ?? ''
    return this.change(async (tx) => {
      const { count } = await tx.product.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, isActive: false } })
      if (!count) throw new DomainError('NOT_FOUND')
      const dish = await staffDish(tx, this.files, id)
      await this.log('product.restored', 'product', id, { product: dish.product.card.name })
      return dish
    })
  }

  /** Sizes that are left out are no longer sold. A size with the same code is the same size, also when it was away for a while. */
  async sizes({ params, body }: Input<{ items: Size[] }>) {
    const { items } = clean(body), productId = params['id'] ?? ''
    if (items.some((s) => !s.code || !s.name)) throw wrong('items', 'name')
    if (twice(items.map((s) => s.code))) throw wrong('items', 'codeTwice')
    if (items.filter((s) => s.isDefault).length !== 1) throw wrong('items', 'oneDefault')
    return this.change(async (tx) => {
      if (!(await tx.product.count({ where: { id: productId, deletedAt: null } }))) throw new DomainError('NOT_FOUND')
      const old = await tx.productVariant.findMany({ where: { productId } }), rows = items.map((s) => old.find((v) => (s.id ? v.id === s.id : v.code === s.code)))
      if (items.some((s, i) => s.id && !rows[i]) || twice(rows.flatMap((r) => r?.id ?? []))) throw wrong('items', 'unknown')
      // First free every code and the default, so that two sizes can change places.
      await tx.productVariant.updateMany({ where: { productId }, data: { isActive: false, isDefault: false } })
      for (const v of old) if (items.some((s, i) => s.code === v.code && rows[i]?.id !== v.id)) await tx.productVariant.update({ where: { id: v.id }, data: { code: `~${v.id.slice(-8)}` } })
      for (const [sortOrder, { id: _, ...s }] of items.entries()) {
        const data = { ...s, nameAr: orNothing(s.nameAr), sizeLabel: orNothing(s.sizeLabel), sortOrder, isActive: true }, row = rows[sortOrder]
        if (row) await tx.productVariant.update({ where: { id: row.id }, data })
        else await tx.productVariant.create({ data: { ...data, id: newId(), productId } })
      }
      const prices = (list: { code: string; priceMinor: number | bigint }[]) => Object.fromEntries(list.map((v) => [v.code, Number(v.priceMinor)]))
      await this.log('product.prices', 'product', productId, { from: prices(old.filter((v) => v.isActive)), to: prices(items) })
      await tx.product.update({ where: { id: productId }, data: { updatedAt: new Date() } })
      return staffDish(tx, this.files, productId)
    })
  }
  async groups({ params, body: { items } }: Input<{ items: { groupId: string; minSelect: number; maxSelect: number }[] }>) {
    const productId = params['id'] ?? ''
    return this.change(async (tx) => {
      if (!(await tx.product.count({ where: { id: productId, deletedAt: null } }))) throw new DomainError('NOT_FOUND')
      const known = new Map((await tx.customizationGroup.findMany({ where: { id: { in: items.map((g) => g.groupId) } }, include: { options: { select: { maxQuantity: true } } } })).map((g) => [g.id, g]))
      if (twice(items.map((g) => g.groupId)) || known.size < items.length) throw wrong('items', 'unknown')
      for (const g of items) if (g.minSelect > g.maxSelect || g.minSelect > (known.get(g.groupId)?.options.length ?? 0) || (known.get(g.groupId)?.display === 'single' && g.maxSelect > 1)) throw wrong('items', 'limits')
      await tx.productCustomizationGroup.deleteMany({ where: { productId } })
      await tx.productCustomizationGroup.createMany({ data: items.map((g, sortOrder) => ({ ...g, productId, sortOrder })) })
      await tx.product.update({ where: { id: productId }, data: { updatedAt: new Date() } })
      await this.log('product.groups', 'product', productId, { groups: items.map((g) => ({ group: known.get(g.groupId)?.key ?? '', min: g.minSelect, max: g.maxSelect })) })
      return staffDish(tx, this.files, productId)
    })
  }

  async categories() { return { items: (await this.db.q.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })).map((c) => ({ ...category(c), isActive: c.isActive, sortOrder: c.sortOrder })) } }
  async addCategory({ body }: Input<CategoryInput>) {
    const b = clean(body), id = newId()
    if (!b.name) throw wrong('name', 'required')
    return this.change(async (tx) => {
      const last = await tx.category.aggregate({ _max: { sortOrder: true } })
      await this.log('category.added', 'category', id, { category: b.name })
      return category(await tx.category.create({ data: { ...b, nameAr: orNothing(b.nameAr), iconKey: orNothing(b.iconKey), id, sortOrder: b.sortOrder ?? (last._max.sortOrder ?? 0) + 1, slug: await freeKey(b.name, id, 60, (slug) => tx.category.count({ where: { slug } })) } }))
    })
  }
  async editCategory({ params, body }: Input<CategoryInput>) {
    const b = clean(body), id = params['id'] ?? ''
    if (!b.name) throw wrong('name', 'required')
    return this.change(async (tx) => {
      if (!(await tx.category.count({ where: { id } }))) throw new DomainError('NOT_FOUND')
      await this.log('category.changed', 'category', id, { category: b.name, ...(b.isActive === undefined ? {} : { isActive: b.isActive }) })
      return category(await tx.category.update({ where: { id }, data: { ...b, nameAr: orNothing(b.nameAr), iconKey: orNothing(b.iconKey) } }))
    })
  }

  /** A group has no limits of its own: each dish sets them. Here they are the widest that make sense. */
  async optionGroups() {
    const { groups } = answersOf(await readMenu(this.db.q, undefined, new Date(), { where: { id: { in: [] } } }), this.files)
    return { items: groups.map((g) => ({ ...g, minSelect: 0, maxSelect: g.display === 'single' ? 1 : Math.max(1, g.options.length) })) }
  }
  private async oneGroup(id: string) { const g = (await this.optionGroups()).items.find((x) => x.id === id); if (!g) throw new DomainError('NOT_FOUND'); return g }
  private async checkGroup(tx: Tx, b: GroupInput, old: { id: string; priceDeltaMinor: bigint }[]) {
    if (!b.name) throw wrong('name', 'required')
    if (b.options.some((o) => !o.name)) throw wrong('options', 'name')
    if (b.display === 'single' && b.options.filter((o) => o.isDefault).length > 1) throw wrong('options', 'oneDefault')
    const ids = b.options.flatMap((o) => o.id ?? []), ingredients = [...new Set(b.options.flatMap((o) => o.ingredientId ?? []))]
    if (twice(ids) || ids.some((id) => !old.some((o) => o.id === id))) throw wrong('options', 'unknown')
    if ((await tx.ingredient.count({ where: { id: { in: ingredients } } })) < ingredients.length) throw wrong('options', 'unknownIngredient')
    if (!may(me().access, 'menu.price') && b.options.some((o) => BigInt(o.priceDeltaMinor) !== (old.find((x) => x.id === o.id)?.priceDeltaMinor ?? 0n))) throw new DomainError('FORBIDDEN')
  }
  async addGroup({ body }: Input<GroupInput>) {
    const b = clean(body), id = newId()
    return this.change(async (tx) => {
      await this.checkGroup(tx, b, [])
      await tx.customizationGroup.create({ data: { id, key: await freeKey(b.name, id, 40, (key) => tx.customizationGroup.count({ where: { key } })), name: b.name, nameAr: orNothing(b.nameAr), display: b.display, allowsHalves: b.allowsHalves, options: { create: b.options.map((o, sortOrder) => ({ ...o, nameAr: orNothing(o.nameAr), id: newId(), sortOrder })) } } })
      await this.log('optionGroup.added', 'option_group', id, { group: b.name, options: b.options.length })
      return this.oneGroup(id)
    })
  }
  /** An option that is left out is deleted. Old orders keep its name and price. */
  async editGroup({ params, body }: Input<GroupInput>) {
    const b = clean(body), id = params['id'] ?? ''
    return this.change(async (tx) => {
      const old = await tx.customizationGroup.findUnique({ where: { id }, include: { options: true, products: { select: { minSelect: true, maxSelect: true } } } })
      if (!old) throw new DomainError('NOT_FOUND')
      await this.checkGroup(tx, b, old.options)
      if (old.products.some((p) => p.minSelect > b.options.length || (b.display === 'single' && p.maxSelect > 1))) throw wrong('options', 'limits')
      await tx.customizationGroup.update({ where: { id }, data: { name: b.name, nameAr: orNothing(b.nameAr), display: b.display, allowsHalves: b.allowsHalves } })
      await tx.customizationOption.deleteMany({ where: { groupId: id, id: { notIn: b.options.flatMap((o) => o.id ?? []) } } })
      for (const [sortOrder, { id: known, ...o }] of b.options.entries()) {
        const data = { ...o, nameAr: orNothing(o.nameAr), sortOrder }
        if (known) await tx.customizationOption.update({ where: { id: known }, data })
        else await tx.customizationOption.create({ data: { ...data, id: newId(), groupId: id } })
      }
      const prices = (list: { name: string; priceDeltaMinor: number | bigint }[]) => list.map((o) => `${o.name}: ${o.priceDeltaMinor}`)
      await this.log('optionGroup.changed', 'option_group', id, { group: b.name, from: prices(old.options), to: prices(b.options) })
      return this.oneGroup(id)
    })
  }

  async importCatalogue({ body: { pizzaNames, basePriceMinor } }: Input<{ pizzaNames: string[]; basePriceMinor?: number }>) {
    if (basePriceMinor !== undefined && !may(me().access, 'menu.price')) throw new DomainError('FORBIDDEN')
    const names = new Set(pizzaNames), wanted = cataloguePizzas.filter((p) => names.has(p.name))
    if (wanted.length < names.size) throw wrong('pizzaNames', 'unknown')
    return this.change(async (tx) => {
      const { created, skipped } = await importPizzas(tx, wanted, () => newId())
      // One size to begin with. The chef adds the others.
      if (basePriceMinor !== undefined) await tx.productVariant.createMany({ data: created.map((p) => ({ id: newId(), productId: p.id, code: 'M', name: 'Medium', nameAr: 'وسط', priceMinor: basePriceMinor, isDefault: true })) })
      if (created.length) await record(this.db, { action: 'catalogue.imported', entity: 'product', changes: { pizzas: created.map((p) => p.name), priceMinor: basePriceMinor ?? null } })
      return { created: created.length, skipped }
    })
  }
}
const category = ({ id, slug, name, nameAr, iconKey }: { id: string; slug: string; name: string; nameAr: string | null; iconKey: string | null }) => ({ id, slug, name, nameAr, iconKey })
Inject(Database)(MenuEditor, undefined, 0)
Inject(PublicUrl)(MenuEditor, undefined, 1)
Controller()(MenuEditor)
route(MenuEditor, 'list', 'GET /staff/products')
route(MenuEditor, 'add', 'POST /staff/products')
route(MenuEditor, 'edit', 'PATCH /staff/products/{id}')
route(MenuEditor, 'archive', 'DELETE /staff/products/{id}')
route(MenuEditor, 'restore', 'POST /staff/products/{id}/restore')
route(MenuEditor, 'sizes', 'PUT /staff/products/{id}/variants')
route(MenuEditor, 'groups', 'PUT /staff/products/{id}/groups')
route(MenuEditor, 'categories', 'GET /staff/categories')
route(MenuEditor, 'addCategory', 'POST /staff/categories')
route(MenuEditor, 'editCategory', 'PATCH /staff/categories/{id}')
route(MenuEditor, 'optionGroups', 'GET /staff/option-groups')
route(MenuEditor, 'addGroup', 'POST /staff/option-groups')
route(MenuEditor, 'editGroup', 'PATCH /staff/option-groups/{id}')
route(MenuEditor, 'importCatalogue', 'POST /staff/catalogue/import')
