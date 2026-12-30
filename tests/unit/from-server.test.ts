import { expect, it } from 'vitest'
import type { Schemas } from '@hbz/contracts'
import { halalFor, productFromServer } from '@hbz/fixtures'

const part = (key: string, kind: string, dietaryTags: string[], isAvailable = true): Schemas['ProductIngredient'] => ({ id: key, key, kind, name: key, nameAr: null, isRemovable: true, portion: 'WHOLE', isAvailable, dietaryTags, allergens: [] })
const dish = (ingredients: Schemas['ProductIngredient'][]) => ({
  card: { id: 'x', slug: 'x', name: 'X', nameAr: null, badge: null, badgeAr: null, fromPriceMinor: 0, thumbnailUrl: null, isAvailable: true, dietaryTags: [], spiceLevel: 0, ratingAverage: null, ratingCount: 0, categoryIds: [], isHalal: false, containsHaram: ['pork' as const] },
  description: '', descriptionAr: null, kind: 'PIZZA' as const, ingredientTags: [], allergens: [], caloriesKcal: null, allowsHalves: true, variants: [], groups: [], art: [], ingredients, popularOptionIds: [],
})
const none = { categories: [], groups: [] }

it('a recipe without a crust is still judged by what is on it', () => {
  expect(halalFor(productFromServer(dish([part('tomato-sauce', 'sauce', []), part('pork-pepperoni', 'meat', ['contains-pork'])]), none))).toEqual({ status: 'NOT_HALAL', because: ['pork'] })
})
it('what ran out is off the pizza for guests, and stays on it for the staff', () => {
  const p = dish([part('classic-hand-tossed', 'crust', []), part('tomato-sauce', 'sauce', []), part('mushrooms', 'vegetable', [], false)])
  expect(productFromServer(p, none).base.toppings).toEqual([])
  expect(productFromServer(p, none, true).base.toppings).toEqual(['mushrooms'])
})
