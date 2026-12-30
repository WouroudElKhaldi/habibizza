import { DomainError } from '../../errors.ts'
import { context } from '../../http.ts'
import { may } from './access.rules.ts'

/** The member of the staff who asks. Only for staff routes: the door has checked the permission of the route already. */
export function me() {
  const c = context()
  if (!c?.staff || !c.userId || !c.sessionId) throw new DomainError('UNAUTHENTICATED')
  return { userId: c.userId, sessionId: c.sessionId, ...c.staff }
}
/** The customer who asks. */
export function customer() {
  const c = context()
  if (c?.kind !== 'CUSTOMER' || !c.userId || !c.sessionId) throw new DomainError('UNAUTHENTICATED')
  return { userId: c.userId, sessionId: c.sessionId }
}
/** Whose orders to look for: those of the customer, or the one that a guest without an account made from their basket. */
export function whose(): { userId: string } | { cartId: string } {
  const c = context()
  return c?.guestCartId ? { cartId: c.guestCartId } : { userId: customer().userId }
}
/** Call this with the branch of the record. A record of another branch looks as if it did not exist. */
export function mustBeIn(permission: string, branchId: string) { if (!may(me().access, permission, branchId)) throw new DomainError('NOT_FOUND') }
/** For the screen of one working place: the branch that was asked for, or the only one this person works in. */
export function oneBranch(permission: string, asked?: string) {
  const [only, ...more] = branchFilter(permission, asked) ?? []
  if (!only || more.length) throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'branchId', rule: 'required' }] })
  return only
}
/** For lists: the branches to show. Undefined means all of them. */
export function branchFilter(permission: string, asked?: string): string[] | undefined {
  const where = me().access.get(permission)
  if (asked) { mustBeIn(permission, asked); return [asked] }
  return where === 'everywhere' ? undefined : [...(where ?? [])]
}
