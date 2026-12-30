import { expect, it } from 'vitest'
import { seedProducts, tagsOf } from '@hbz/fixtures'

const base = seedProducts.find((p) => p.slug === 'margherita')?.base
it('a pizza is vegetarian only as long as nothing on it is meat', () => {
  if (!base) throw new Error('No Margherita')
  expect(tagsOf(base)).toContain('vegetarian')
  expect(tagsOf({ ...base, toppings: [...base.toppings, 'beef-pepperoni'] })).not.toContain('vegetarian')
  expect(tagsOf({ ...base, toppings: [...base.toppings, 'pork-pepperoni'] })).toEqual(['contains-pork'])
})
