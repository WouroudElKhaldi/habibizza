import { expect, it } from 'vitest'
import type { Schemas } from '@hbz/contracts'
import { halalFor, productFromServer, removable, wishOf, type Pick } from '@hbz/fixtures'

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
it('a dish goes to the server with its own ids, and only what differs from the menu', () => {
  const option = (key: string) => ({ id: `option-${key}`, ingredientKey: key, name: key, nameAr: null, priceDeltaMinor: 100, maxQuantity: 1, iconUrl: null, isDefault: false, isAvailable: true, dietaryTags: [], allergens: [] })
  const group = (key: string, display: 'single' | 'multi', ...keys: string[]) => ({ id: key, key, name: key, nameAr: null, display, allowsHalves: true, minSelect: 0, maxSelect: 5, options: keys.map(option) })
  const groups = [group('crust', 'single', 'classic-hand-tossed', 'thin'), group('sauce', 'single', 'tomato-sauce', 'pesto'), group('topping', 'multi', 'olives')], menu = { categories: [], groups } as unknown as Parameters<typeof productFromServer>[1]
  const make = (id: string, ...more: Schemas['ProductIngredient'][]) => { const d = dish([part('classic-hand-tossed', 'crust', []), part('tomato-sauce', 'sauce', []), ...more]); return productFromServer({ ...d, card: { ...d.card, id }, groups: groups.map((g) => ({ id: g.id, minSelect: 0, maxSelect: 5 })), variants: [{ id: `${id}-medium`, code: 'M', name: 'Medium', nameAr: null, sizeLabel: null, priceMinor: 900, visualScale: 1, isDefault: true }] }, menu) }
  const a = make('a', part('mushrooms', 'vegetable', []), { ...part('basil', 'herb', []), isRemovable: false }), b = make('b', part('onion', 'vegetable', [])), wish = (o: Partial<Pick>, qty = 1) => wishOf([a, b], { id: 'l', qty, pick: { productId: 'a', size: 'M', choices: [], removed: [], ...o } })
  expect(wish({ crust: 'classic-hand-tossed', sauce: 'tomato-sauce' }, 2)).toEqual({ variantId: 'a-medium', quantity: 2, choices: [], removedIngredientIds: [] })
  expect(wish({ crust: 'thin', sauce: 'pesto', choices: [{ key: 'olives', portion: 'LEFT', intensity: 'EXTRA' }], removed: ['mushrooms'] })).toEqual({ variantId: 'a-medium', quantity: 1, removedIngredientIds: ['mushrooms'], choices: [
    { optionId: 'option-thin', quantity: 1, portion: 'WHOLE', intensity: 'NORMAL' }, { optionId: 'option-pesto', quantity: 1, portion: 'WHOLE', intensity: 'NORMAL' }, { optionId: 'option-olives', quantity: 1, portion: 'LEFT', intensity: 'EXTRA' }] })
  // Each half keeps its own sauce.
  expect(wish({ sauce: 'pesto', other: 'b', removed: ['onion'] })).toMatchObject({ otherHalfProductId: 'b', choices: [], removedIngredientIds: ['onion'] })
  expect([wish({ productId: 'gone' }), wish({ choices: [{ key: 'gold', portion: 'WHOLE', intensity: 'NORMAL' }] }), wish({ removed: ['basil'] })]).toEqual([undefined, undefined, undefined])
  expect(removable(a)).toEqual(['mushrooms'])
})
