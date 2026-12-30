import { expect, it } from 'vitest'
import { held, placesOf, unchanged } from '../../apps/dashboard/src/office/held-roles'

const at = (roleId: string, branchId: string | null) => ({ roleId, branchId })
const mixed = [at('waiter', 'beirut'), at('manager', 'jbeil')]

it('a new person gets every chosen role in every chosen branch', () => {
  expect(held([], ['waiter', 'chef'], ['beirut'])).toEqual([at('waiter', 'beirut'), at('chef', 'beirut')])
  expect(held([], ['waiter'], [])).toEqual([at('waiter', null)])
})
it('a manager in one branch and waiter in another never becomes a manager in both by another change', () => {
  expect(held(mixed, ['waiter', 'manager'], ['beirut', 'jbeil'])).toEqual(mixed)
  expect(held(mixed, ['waiter', 'manager', 'chef'], ['beirut', 'jbeil'])).toEqual([...mixed, at('chef', 'beirut'), at('chef', 'jbeil')])
  expect(held(mixed, ['waiter', 'manager'], ['beirut', 'jbeil', 'tripoli'])).toEqual([at('waiter', 'beirut'), at('waiter', 'tripoli'), at('manager', 'jbeil'), at('manager', 'tripoli')])
  expect(held(mixed, ['waiter'], ['beirut', 'jbeil'])).toEqual([at('waiter', 'beirut')])
})
it('a role everywhere next to a role in one branch: the second stays small', () => {
  const both = [at('cashier', null), at('manager', 'jbeil')]
  expect(placesOf(both)).toEqual([])
  expect(held(both, ['cashier', 'manager', 'waiter'], [])).toEqual([...both, at('waiter', null)])
})
it('no role gets lost when its only branch goes', () => {
  expect(held(mixed, ['waiter', 'manager'], ['beirut'])).toEqual([at('waiter', 'beirut'), at('manager', 'beirut')])
})
it('sees when nothing was changed, in whatever order', () => {
  expect(unchanged(mixed, ['manager', 'waiter'], ['jbeil', 'beirut'])).toBe(true)
  expect(unchanged(mixed, ['manager', 'waiter'], [])).toBe(false)
})
