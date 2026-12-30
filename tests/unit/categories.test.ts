import { afterAll, expect, it } from 'vitest'
import { categories, learnCategories } from '../../packages/fixtures/src'

const before = [...categories]
afterAll(() => { categories.splice(0, categories.length, ...before) })
it('the categories of the server take the place of the example ones, in its order', () => {
  // The screens hold on to this list, so it must stay the same one.
  const screens = categories
  learnCategories([{ slug: 'kids', name: 'Kids', nameAr: null, iconKey: 'rocket' }, { slug: 'classic', name: 'Classics', nameAr: 'كلاسيك', iconKey: 'flame' }])
  expect(screens).toEqual([{ slug: 'kids', name: ['Kids', 'Kids'], icon: 'slice' }, { slug: 'classic', name: ['Classics', 'كلاسيك'], icon: 'flame' }])
})
