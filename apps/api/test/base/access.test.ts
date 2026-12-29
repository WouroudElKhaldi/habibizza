import { describe, expect, it } from 'vitest'
import { accessOf, covers, forAllBranches, mayGive, may, onlyIn, type Exception, type Holder } from '../../src/modules/access/access.rules.ts'

const all = ['orders.read', 'orders.cancel', 'menu.manage', 'roles.manage', 'staff.manage'], now = new Date('2027-01-01T12:00:00Z'), later = (h: number) => new Date(now.getTime() + h * 3_600_000)
const holder = (key: string, branchId: string | null, permissions: string[], ...exceptions: Exception[]): Holder => ({ grants: [{ key, branchId, permissions }], exceptions, home: null })
const no = (permission: string, expiresAt: Date | null = null): Exception => ({ permission, effect: 'DENY', expiresAt }), yes = (permission: string, expiresAt: Date | null = null): Exception => ({ permission, effect: 'ALLOW', expiresAt })
const of = (h: Holder, at = now) => accessOf(h, all, at)

describe('what somebody may do', () => {
  it('comes from the role, in its branch only', () => {
    const a = of(holder('desk', 'A', ['orders.read']))
    expect([may(a, 'orders.read'), may(a, 'orders.read', 'A'), may(a, 'orders.read', 'B'), may(a, 'orders.cancel')]).toEqual([true, true, false, false])
  })
  it('a personal no beats every yes, but never the owner', () => {
    expect(may(of(holder('manager', null, all, no('orders.read'))), 'orders.read')).toBe(false)
    expect(may(of(holder('manager', null, ['orders.read'], yes('orders.cancel'), no('orders.read'))), 'orders.cancel')).toBe(true)
    expect([...of(holder('owner', null, [], ...all.map((p) => no(p)))).keys()]).toEqual(all)
  })
  it('an exception ends by itself', () => {
    const h = holder('desk', null, [], yes('orders.cancel', later(1)))
    expect([may(of(h), 'orders.cancel'), may(of(h, later(1)), 'orders.cancel')]).toEqual([true, false])
  })
  it('somebody of one branch never changes what counts for all, however it is given', () => {
    for (const p of forAllBranches) expect(may(accessOf(holder('manager', 'A', [p], yes(p)), [p], now), p)).toBe(false)
  })
  it('on a shared tablet only its branch counts', () => {
    const a = onlyIn(of(holder('manager', null, all)), 'B')
    expect([may(a, 'orders.read', 'B'), may(a, 'orders.read', 'A')]).toEqual([true, false])
    expect(onlyIn(of(holder('desk', 'A', ['orders.read'])), 'B').size).toBe(0)
  })
  it('a permission that does not exist gives nothing', () => expect(of(holder('desk', null, ['orders.everything'], yes('x'))).size).toBe(0))
})

describe('nobody gives what they do not have', () => {
  const actor = of(holder('head', null, ['orders.read', 'roles.manage'])), empty = holder('none', null, []), give = (before: Holder, after: Holder) => mayGive(actor, before, after, all, now)
  it.each<[string, Holder, Holder, boolean]>([
    ['a role they could have themselves', empty, holder('desk', 'A', ['orders.read']), true],
    ['a role with more', empty, holder('desk', 'A', ['orders.read', 'orders.cancel']), false],
    ['a personal yes', empty, holder('none', null, [], yes('orders.cancel')), false],
    ['a yes that ends in an hour', empty, holder('none', null, [], yes('orders.cancel', later(1))), false],
    ['a longer yes than before', holder('none', null, [], yes('orders.cancel', later(1))), holder('none', null, [], yes('orders.cancel', later(9))), false],
    ['the end of a no', holder('m', null, ['orders.cancel'], no('orders.cancel')), holder('m', null, ['orders.cancel']), false],
    ['a no that ends soon instead of never', holder('m', null, ['orders.cancel'], no('orders.cancel')), holder('m', null, ['orders.cancel'], no('orders.cancel', later(1))), false],
    ['another branch', holder('m', 'A', ['orders.cancel']), holder('m', 'B', ['orders.cancel']), false],
    ['less than before', holder('m', null, ['orders.cancel', 'orders.read']), empty, true],
    ['nothing new', holder('m', null, ['orders.cancel']), holder('m', null, ['orders.cancel']), true],
  ])('%s', (_, before, after, ok) => expect(give(before, after)).toBe(ok))
  it('everywhere is more than any list of branches', () => {
    const some = of(holder('m', 'A', ['orders.read'])), every = of(holder('m', null, ['orders.read']))
    expect([covers(every, some), covers(some, every)]).toEqual([true, false])
  })
})
