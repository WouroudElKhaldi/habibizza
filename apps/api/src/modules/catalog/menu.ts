import { createHash } from 'node:crypto'
import type { Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { safety, tagsOf, type Group, type Ingredient, type Product } from '../customization/customization.rules.ts'

// The menu as it is now in one branch, read once for the screens and for the rules.

const inside = {
  variants: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }] }, categories: { select: { categoryId: true }, orderBy: { category: { sortOrder: 'asc' } } }, images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
  ingredients: { include: { ingredient: true } }, groups: { orderBy: [{ sortOrder: 'asc' }, { groupId: 'asc' }] },
} satisfies Prisma.ProductInclude
type Row = Prisma.ProductGetPayload<{ include: typeof inside }>
export type Dish = { row: Row; rule: Product; /** The dish itself was switched off here. */ isOff: boolean; /** As on the menu, with everything on it. */ isAvailable: boolean; isHalal: boolean; containsHaram: string[]; allergens: string[] }
export type Menu = Awaited<ReturnType<typeof readMenu>>

/** Off by hand and not back yet. */
const off = (now: Date) => ({ isAvailable: false, OR: [{ resumesAt: null }, { resumesAt: { gt: now } }] })
const kinds = ['crust', 'sauce', 'cheese'], rank = (kind: string) => (kinds.indexOf(kind) + 1 || 9)

/** Without a branch nothing is sold out: what there is in general. `forStaff` picks dishes, hidden ones and those without a price too, archived ones only when asked for, and also reads a hidden branch. */
export async function readMenu(q: Tx, branchId: string | undefined, now: Date, forStaff?: { where: Prisma.ProductWhereInput; take?: number }) {
  const [branch, products, groupRows, categories, noIngredient, noProduct] = await Promise.all([
    branchId ? q.branch.count({ where: { id: branchId, ...(forStaff ? {} : { isActive: true }) } }) : 1,
    // Nobody can order a dish without a price.
    q.product.findMany({ ...(forStaff ? { ...forStaff, where: { deletedAt: null, ...forStaff.where } } : { where: { isActive: true, deletedAt: null, variants: { some: { isActive: true } } } }), include: inside, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    q.customizationGroup.findMany({ include: { options: { include: { ingredient: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }, orderBy: { key: 'asc' } }),
    q.category.findMany({ where: forStaff ? {} : { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    branchId ? q.branchIngredientAvailability.findMany({ where: { branchId, ...off(now) }, select: { ingredientId: true } }) : [],
    branchId ? q.branchProductAvailability.findMany({ where: { branchId, OR: [off(now), { stockCount: 0 }] }, select: { productId: true } }) : [],
  ])
  if (!branch) throw new DomainError('NOT_FOUND')
  const gone = new Set(noIngredient.map((x) => x.ingredientId)), goneDishes = new Set(noProduct.map((x) => x.productId)), categoryIds = new Set(categories.map((c) => c.id))

  const groups = new Map(groupRows.map((row) => [row.id, { row, options: row.options.map((o): Group['options'][number] => ({ id: o.id, priceDeltaMinor: o.priceDeltaMinor, maxQuantity: o.maxQuantity, isAvailable: o.isAvailable && !(o.ingredientId && gone.has(o.ingredientId)), ingredient: o.ingredient })) }]))
  const dishes = products.map((row): Dish => {
    // The order in which a pizza is made, and the toppings as the chef named them.
    const place = (i: { kind: string; key: string }) => rank(i.kind) * 1_000 + (row.ingredientTags.indexOf(i.key) + 1 || 999)
    const ingredients = row.ingredients.toSorted((a, b) => place(a.ingredient) - place(b.ingredient) || (a.ingredient.key < b.ingredient.key ? -1 : 1))
    const rule: Product = {
      id: row.id, allowsHalves: row.allowsHalves, ingredients, allergens: row.allergens, dietaryTags: row.dietaryTags,
      groups: row.groups.flatMap((g) => { const found = groups.get(g.groupId); return found ? [{ id: g.groupId, display: found.row.display, allowsHalves: found.row.allowsHalves, minSelect: g.minSelect, maxSelect: g.maxSelect, options: found.options }] : [] }),
    }
    return {
      row: { ...row, dietaryTags: tagsOf(rule), ingredients, categories: row.categories.filter((c) => categoryIds.has(c.categoryId)) }, rule, ...safety([rule], ingredients.map((x): Ingredient => x.ingredient)),
      isOff: goneDishes.has(row.id), isAvailable: !goneDishes.has(row.id) && !ingredients.some((x) => x.isRequired && gone.has(x.ingredientId)),
    }
  })
  return { categories, dishes, groups, gone }
}

/** The menu in the words of openapi.yaml. `files` is the address of the pictures. */
export function answersOf({ categories, dishes, groups, gone }: Menu, files: string) {
  const url = (key: string) => `${files}/${key}`
  const optionGroups = new Map([...groups].map(([id, { row, options }]) => [id, {
    id, key: row.key, name: row.name, nameAr: row.nameAr, display: row.display, allowsHalves: row.allowsHalves,
    options: row.options.map((o, i) => ({
      id: o.id, name: o.name, nameAr: o.nameAr, priceDeltaMinor: Number(o.priceDeltaMinor), maxQuantity: o.maxQuantity, iconUrl: o.iconKey ? url(o.iconKey) : null, isDefault: o.isDefault, isAvailable: options[i]?.isAvailable ?? false,
      dietaryTags: o.ingredient?.dietaryTags ?? [], allergens: o.ingredient?.allergens ?? [], ingredientKey: o.ingredient?.key ?? null,
    })),
  }]))
  const products = dishes.map(({ row: p, isAvailable, isHalal, containsHaram, allergens }) => {
    const mine = p.groups.map((g) => ({ id: g.groupId, minSelect: g.minSelect, maxSelect: g.maxSelect })), known = new Set(mine.flatMap((g) => optionGroups.get(g.id)?.options.map((o) => o.id) ?? [])), picture = p.images.find((i) => i.layer === 'THUMBNAIL')
    return {
      card: {
        id: p.id, slug: p.slug, name: p.name, nameAr: p.nameAr, badge: p.badge, badgeAr: p.badgeAr, fromPriceMinor: p.variants.length ? Math.min(...p.variants.map((v) => Number(v.priceMinor))) : 0, thumbnailUrl: picture ? url(picture.storageKey) : null, isAvailable,
        dietaryTags: p.dietaryTags, spiceLevel: p.spiceLevel, ratingAverage: p.ratingAverage === null ? null : Number(p.ratingAverage), ratingCount: p.ratingCount, categoryIds: p.categories.map((c) => c.categoryId), isHalal, containsHaram,
      },
      description: p.description, descriptionAr: p.descriptionAr, kind: p.kind, ingredientTags: p.ingredientTags, allergens, caloriesKcal: p.caloriesKcal, allowsHalves: p.allowsHalves,
      variants: p.variants.map((v) => ({ id: v.id, code: v.code, name: v.name, nameAr: v.nameAr, sizeLabel: v.sizeLabel, priceMinor: Number(v.priceMinor), visualScale: Number(v.visualScale), isDefault: v.isDefault })),
      groups: mine, art: p.images.map((i) => ({ layer: i.layer, url: url(i.storageKey), width: i.width, height: i.height, placement: i.placement })), popularOptionIds: p.popularOptionIds.filter((o) => known.has(o)),
      ingredients: p.ingredients.map(({ ingredient: i, isRemovable, portion }) => ({ id: i.id, key: i.key, kind: i.kind, name: i.name, nameAr: i.nameAr, isRemovable, portion, isAvailable: !gone.has(i.id), dietaryTags: i.dietaryTags, allergens: i.allergens })),
    }
  })
  const menu = { categories: categories.map(({ id, slug, name, nameAr, iconKey }) => ({ id, slug, name, nameAr, iconKey })), products, groups: [...optionGroups.values()] }
  return { ...menu, optionGroups, version: createHash('sha256').update(JSON.stringify(menu)).digest('base64url').slice(0, 16) }
}
type Answers = ReturnType<typeof answersOf>
/** A dish on its own page brings its options with it. */
export const withGroups = (p: Answers['products'][number], groups: Answers['optionGroups']) => ({ ...p, groups: p.groups.flatMap((g) => { const found = groups.get(g.id); return found ? [{ ...found, ...g }] : [] }) })

/** Dishes as the staff see them: also hidden, and with 0 as long as there is no price. */
export async function staffDishes(q: Tx, files: string, branchId: string | undefined, where: Prisma.ProductWhereInput, take?: number) {
  const menu = await readMenu(q, branchId, new Date(), { where, ...(take ? { take } : {}) }), { products, optionGroups } = answersOf(menu, files)
  return products.map((p, i) => { const row = menu.dishes[i]?.row; return { product: withGroups(p, optionGroups), isActive: row?.isActive ?? false, updatedAt: row?.updatedAt ?? new Date(), sortOrder: row?.sortOrder ?? 0 } })
}
export async function staffDish(q: Tx, files: string, id: string, branchId?: string) {
  const [found] = await staffDishes(q, files, branchId, { id })
  if (!found) throw new DomainError('NOT_FOUND')
  const { sortOrder: _, ...dish } = found
  return dish
}
