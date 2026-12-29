import { expect, it } from 'vitest'
import { matches } from '@hbz/shared'
import { blank } from './help'

const names = blank().products.filter((p) => p.kind === 'PIZZA'), found = (q: string) => names.filter((p) => matches(q, ...p.name)).map((p) => p.slug)
it('the search forgives one letter, and two in a long word', () => {
  expect(found('margarita')).toEqual(['margherita'])
  expect(found('diavolo')).toEqual(['diavola'])
  expect(found('مارجريتا').length).toBeLessThanOrEqual(1)
})
it('but it does not find just anything', () => {
  expect(found('pineapple')).toEqual([])
  expect(found('dia')).toEqual(['diavola'])
  expect(found('xyz')).toEqual([])
})
