import { describe, expect, it } from 'vitest'
import { fits, moved, optionInputs, type Option } from '../../apps/dashboard/src/office/choices'

const option = (id: string, x: Partial<Option> = {}): Option => ({ id, name: id, nameAr: null, priceDeltaMinor: 50, maxQuantity: 1, iconUrl: null, isDefault: false, isAvailable: true, dietaryTags: [], allergens: [], ingredientKey: id, ...x })

describe('choices of a dish', () => {
  const all = [option('ham'), option('corn', { nameAr: 'ذرة' }), option('olive')]
  it('sends every choice along, because one that is left out is deleted', () => {
    expect(optionInputs(all)).toEqual([{ id: 'ham', name: 'ham', priceDeltaMinor: 50 }, { id: 'corn', name: 'corn', nameAr: 'ذرة', priceDeltaMinor: 50 }, { id: 'olive', name: 'olive', priceDeltaMinor: 50 }])
  })
  it('goes one place up, and the first one stays', () => {
    expect(moved(all, 'olive').map((o) => o.id)).toEqual(['ham', 'olive', 'corn'])
    expect(moved(all, 'ham')).toBe(all)
    expect(moved(all, 'gone')).toBe(all)
  })
  it('offers only what belongs there', () => {
    expect([fits('sauce', 'sauce'), fits('sauce', 'crust'), fits('cheese', 'meat'), fits('topping', 'meat'), fits('extra', 'sauce'), fits('extra-sweet', 'crust')]).toEqual([true, false, false, true, true, false])
  })
})
