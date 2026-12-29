// 326 ingredients and 195 pizzas, all switched off and without a price. The chef gives a price, then switches one on.
import catalogue from '../../../docs/10-pizza-catalogue/catalogue.json' with { type: 'json' }
import { seedId, type Db } from './db.ts'

export const slugOf = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** The catalogue names a style, not a crust. The chef changes it where it matters. */
const CRUST = 'classic-hand-tossed'
const dietary = (tags: string[]) => tags.filter((t) => t !== 'halal-possible')

export async function seedIngredients(db: Db) {
  await db.ingredient.createMany({ skipDuplicates: true, data: catalogue.ingredients.map((i) => ({ id: seedId(`ingredient:${i.key}`), key: i.key, name: i.name, nameAr: i.nameAr, kind: i.kind, allergens: i.allergens, dietaryTags: i.tags })) })
}

export async function seedCatalogue(db: Db) {
  await seedIngredients(db)
  const idOf = new Map((await db.ingredient.findMany({ select: { id: true, key: true } })).map((i) => [i.key, i.id]))
  const pizzas = [
    ...catalogue.pizzas.map((p) => ({ ...p, styleKey: p.style as string | null, description: '' })),
    ...catalogue.crazyPizzas.map((p) => ({ ...p, styleKey: null, description: p.where, spice: 0 })),
  ].map((p, i) => ({ ...p, slug: slugOf(p.name), sortOrder: i }))
  const slugs = new Set(pizzas.map((p) => p.slug))
  if (slugs.size !== pizzas.length) throw new Error('Two pizzas in the catalogue have the same address name')

  await db.$transaction(async (tx) => {
    const there = new Set((await tx.product.findMany({ where: { slug: { in: [...slugs] } }, select: { slug: true } })).map((p) => p.slug))
    const missing = pizzas.filter((p) => !there.has(p.slug))
    await tx.product.createMany({ data: missing.map((p) => ({
      id: seedId(`product:${p.slug}`), slug: p.slug, name: p.name, nameAr: p.nameAr, description: p.description, styleKey: p.styleKey, spiceLevel: p.spice,
      dietaryTags: dietary(p.tags), ingredientTags: p.toppings, allergens: p.allergens, allowsHalves: true, isActive: false, sortOrder: p.sortOrder,
    })) })
    await tx.productIngredient.createMany({ data: missing.flatMap((p) => [...new Set([CRUST, p.sauce, ...p.toppings])].filter(Boolean).map((key) => {
      const ingredientId = idOf.get(key)
      if (!ingredientId) throw new Error(`${p.name} names an unknown ingredient: ${key}`)
      return { productId: seedId(`product:${p.slug}`), ingredientId, isRemovable: key !== p.sauce && key !== CRUST }
    })) })
  }, { timeout: 60_000 })
}
