import catalogue from '../../../../../docs/10-pizza-catalogue/catalogue.json' with { type: 'json' }
import type { Tx } from '../../database.ts'

export const slugOf = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** The catalogue names a style, not a crust. The chef changes it where it matters. */
const CRUST = 'classic-hand-tossed'

export const catalogueIngredients = catalogue.ingredients
export const cataloguePizzas = [
  ...catalogue.pizzas.map((p) => ({ ...p, styleKey: p.style as string | null, description: '' })),
  ...catalogue.crazyPizzas.map((p) => ({ ...p, styleKey: null, description: p.where, spice: 0 })),
].map((p, i) => ({ ...p, slug: slugOf(p.name), sortOrder: i }))
if (new Set(cataloguePizzas.map((p) => p.slug)).size !== cataloguePizzas.length) throw new Error('Two pizzas in the catalogue have the same address name')

/** Puts pizzas of the catalogue on our list, switched off. One that is there already, also under another name in the address, is left alone. */
export async function importPizzas(q: Tx, wanted: typeof cataloguePizzas, id: (slug: string) => string) {
  const there = await q.product.findMany({ where: { OR: [{ slug: { in: wanted.map((p) => p.slug) } }, { name: { in: wanted.map((p) => p.name) } }] }, select: { slug: true, name: true } }), slugs = new Set(there.map((p) => p.slug)), names = new Set(there.map((p) => p.name))
  const known = (p: { slug: string; name: string }) => slugs.has(p.slug) || names.has(p.name), missing = wanted.filter((p) => !known(p)).map((p) => ({ ...p, id: id(p.slug) }))
  const idOf = new Map((await q.ingredient.findMany({ select: { id: true, key: true } })).map((i) => [i.key, i.id]))
  await q.product.createMany({ data: missing.map((p) => ({
    id: p.id, slug: p.slug, name: p.name, nameAr: p.nameAr, description: p.description, styleKey: p.styleKey, spiceLevel: p.spice,
    dietaryTags: p.tags.filter((t) => t !== 'halal-possible'), ingredientTags: p.toppings, allergens: p.allergens, allowsHalves: true, isActive: false, sortOrder: p.sortOrder,
  })) })
  await q.productIngredient.createMany({ data: missing.flatMap((p) => [...new Set([CRUST, p.sauce, ...p.toppings])].filter(Boolean).map((key) => {
    const ingredientId = idOf.get(key)
    if (!ingredientId) throw new Error(`${p.name} names an unknown ingredient: ${key}`)
    return { productId: p.id, ingredientId, isRemovable: key !== p.sauce && key !== CRUST }
  })) })
  return { created: missing, skipped: wanted.filter(known).map((p) => p.name) }
}
