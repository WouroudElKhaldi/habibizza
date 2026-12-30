import { DomainError } from '../../errors.ts'
import type { Intensity, Portion } from '../../generated/prisma/enums.ts'
import type { Extra } from '../pricing/pricing.rules.ts'

// May this pizza be made as asked, and what is then on it: price, allergens and halal follow every change.

export type Ingredient = { id: string; /** crust, sauce, cheese, meat … */ kind: string; allergens: readonly string[]; dietaryTags: readonly string[] }
export type Option = { id: string; priceDeltaMinor: bigint; maxQuantity: number; /** False also when its ingredient is sold out here. */ isAvailable: boolean; ingredient: Ingredient | null }
export type Group = { id: string; display: string; /** May go on one half only. */ allowsHalves: boolean; minSelect: number; maxSelect: number; options: readonly Option[] }
export type Product = {
  id: string
  allowsHalves: boolean
  /** With its crust. Empty for a drink or a side: there `allergens` and `dietaryTags` say everything. */
  ingredients: readonly { ingredient: Ingredient; isRemovable: boolean }[]
  groups: readonly Group[]
  allergens: readonly string[]
  dietaryTags: readonly string[]
}
export type Choice = { optionId: string; quantity: number; portion: Portion; intensity: Intensity }
export type Wish = { choices: readonly Choice[]; removedIngredientIds: readonly string[] }
export type Made = {
  /** For the price, one for each choice in the same order. */
  extras: Extra[]
  /** Everything on it now, to look up what is sold out. */
  ingredientIds: string[]
  allergens: string[]
  isHalal: boolean
  /** Not halal and empty: nobody can say for sure. */
  containsHaram: ('pork' | 'alcohol')[]
}

const refuse = (details: Record<string, unknown>) => new DomainError('OPTION_RULE_VIOLATED', details)

/** `other` is the second pizza of a half and half. The crust and the groups are those of the first. */
export function make(product: Product, wish: Wish, other?: Product): Made {
  if (other && (other.id === product.id || !product.allowsHalves || !other.allowsHalves)) throw refuse({ otherHalfProductId: other.id })
  const own = [...product.ingredients, ...(other?.ingredients.filter((x) => x.ingredient.kind !== 'crust') ?? [])]

  for (const id of wish.removedIngredientIds) {
    const parts = own.filter((x) => x.ingredient.id === id)
    if (!parts.length || parts.some((x) => !x.isRemovable)) throw refuse({ ingredientId: id })
  }
  const chosen = wish.choices.map((c) => {
    const group = product.groups.find((g) => g.options.some((o) => o.id === c.optionId)), option = group?.options.find((o) => o.id === c.optionId)
    if (!group || !option) throw refuse({ optionId: c.optionId })
    if (!option.isAvailable) throw new DomainError('ITEM_UNAVAILABLE', { optionId: option.id })
    if (c.portion !== 'WHOLE' && !group.allowsHalves) throw refuse({ optionId: option.id, portion: c.portion })
    const single = group.display === 'single'
    if (!Number.isInteger(c.quantity) || c.quantity < 1 || c.quantity > (single ? 1 : option.maxQuantity) || (single && (c.portion !== 'WHOLE' || c.intensity !== 'NORMAL'))) throw refuse({ optionId: option.id, max: option.maxQuantity })
    return { ...c, group, option, single }
  })
  if (new Set(chosen.map((c) => `${c.optionId} ${c.portion}`)).size < chosen.length) throw refuse({ choices: 'twice' })

  /** A crust or a sauce takes the place of what the menu puts there. */
  const replaced = new Set<string>()
  for (const g of product.groups) {
    const mine = new Set(chosen.filter((c) => c.group.id === g.id).map((c) => c.optionId)).size
    const kinds = new Set(g.display === 'single' ? g.options.map((o) => o.ingredient?.kind) : []), menu = own.filter((x) => kinds.has(x.ingredient.kind))
    if (mine > g.maxSelect || (mine < g.minSelect && !menu.length)) throw refuse({ groupId: g.id, min: g.minSelect, max: g.maxSelect })
    if (!mine) continue
    // Each half keeps its own sauce; there is no single one to change.
    if (other && kinds.has('sauce')) throw refuse({ groupId: g.id, otherHalfProductId: other.id })
    for (const x of menu) replaced.add(x.ingredient.id)
  }

  const off = new Set([...wish.removedIngredientIds, ...replaced])
  const on = [...own.map((x) => x.ingredient).filter((i) => !off.has(i.id)), ...chosen.flatMap((c) => c.option.ingredient ?? [])]
  return {
    // What the menu puts on it anyway costs nothing.
    extras: chosen.map((c) => ({ priceMinor: c.single && product.ingredients.some((x) => x.ingredient.id === c.option.ingredient?.id) ? 0n : c.option.priceDeltaMinor, quantity: c.quantity, portion: c.portion, intensity: c.intensity })),
    ingredientIds: [...new Set(on.map((i) => i.id))],
    ...safety(other ? [product, other] : [product], on),
  }
}

/** What the filters go by. Worked out from everything on it: one slice of meat and it is no longer vegetarian. Only a dish without ingredients is believed as it was typed. */
export function tagsOf({ ingredients, dietaryTags }: Pick<Product, 'ingredients' | 'dietaryTags'>): string[] {
  if (!ingredients.length) return [...dietaryTags]
  const all = (...of: string[]) => ingredients.every((x) => of.some((t) => x.ingredient.dietaryTags.includes(t)))
  return [...new Set([...ingredients.flatMap((x) => x.ingredient.dietaryTags).filter((t) => t.startsWith('contains-')), ...(all('vegetarian', 'vegan') ? ['vegetarian'] : []), ...(all('vegan') ? ['vegan'] : [])])]
}

/** What a guest must know about these dishes with exactly these ingredients. */
export function safety(products: readonly Product[], on: readonly Ingredient[]): Pick<Made, 'allergens' | 'isHalal' | 'containsHaram'> {
  const tags = [...on.flatMap((i) => i.dietaryTags), ...products.filter((p) => !p.ingredients.length).flatMap((p) => p.dietaryTags)]
  const containsHaram = (['pork', 'alcohol'] as const).filter((x) => tags.includes(`contains-${x}`))
  return {
    // An allergen that the chef noted and no ingredient explains stays, whatever is taken off.
    allergens: [...new Set([...on.flatMap((i) => i.allergens), ...products.flatMap((p) => p.allergens.filter((a) => !p.ingredients.some((x) => x.ingredient.allergens.includes(a))))])].sort(),
    isHalal: !containsHaram.length && !tags.includes('religious-review') && on.every((i) => i.dietaryTags.includes('halal-possible')),
    containsHaram,
  }
}
