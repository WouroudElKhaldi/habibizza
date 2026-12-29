import type { Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { safety, type Group, type Ingredient, type Product } from '../customization/customization.rules.ts'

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

/** Without a branch nothing is sold out: what there is in general. */
export async function readMenu(q: Tx, branchId: string | undefined, now: Date) {
  const [branch, products, groupRows, categories, noIngredient, noProduct] = await Promise.all([
    branchId ? q.branch.count({ where: { id: branchId, isActive: true } }) : 1,
    // Nobody can order a dish without a price.
    q.product.findMany({ where: { isActive: true, deletedAt: null, variants: { some: { isActive: true } } }, include: inside, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    q.customizationGroup.findMany({ include: { options: { include: { ingredient: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } }, orderBy: { key: 'asc' } }),
    q.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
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
      row: { ...row, ingredients, categories: row.categories.filter((c) => categoryIds.has(c.categoryId)) }, rule, ...safety([rule], ingredients.map((x): Ingredient => x.ingredient)),
      isOff: goneDishes.has(row.id), isAvailable: !goneDishes.has(row.id) && !ingredients.some((x) => x.isRequired && gone.has(x.ingredientId)),
    }
  })
  return { categories, dishes, groups, gone }
}
