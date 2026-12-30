import { expect, it } from 'vitest'
import { builtInLook } from '@hbz/fixtures'
import { lookFromServer, lookToServer } from '../../apps/dashboard/src/office/look-from-server'

const id = '00000000-0000-7000-8000-000000000001', tokens = { ...builtInLook.tokens, brand: '#112233', corners: 'soft' }
const sections = [{ id, type: 'collection' as const, title: 'From the saj', titleAr: 'من الصاج', config: { category: 'saj' }, isActive: false }]
it('a look comes back from the screen as it was, with what its sections lead to', () => { expect(lookToServer(lookFromServer({ tokens, sections }), 'Winter')).toEqual({ name: 'Winter', tokens, sections }) })
it('a look without a first page shows the one that is live', () => {
  expect(lookFromServer({ tokens }, { tokens, sections }).sections).toMatchObject([{ type: 'collection', on: false, config: { category: 'saj' } }])
  expect(lookFromServer({ tokens }).sections).toEqual([])
})
it('a section without a title of its own has the usual one', () => { expect(lookFromServer({ tokens, sections: [{ type: 'best', config: {}, isActive: true }] }).sections[0]?.title[0]).toBe('People love these') })
