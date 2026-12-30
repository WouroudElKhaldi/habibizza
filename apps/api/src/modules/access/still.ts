import type { Database } from '../../database.ts'
import { allPermissions, holderOf } from '../auth/identity.ts'
import { accessOf, may } from './access.rules.ts'

/** For a live line that stays open for hours: is this person still signed in, and may they still see this branch? */
export async function stillMay(db: Database, who: { userId: string; sessionId: string }, permission: string, branchId?: string) {
  const s = await db.apart.session.findUnique({ where: { id: who.sessionId }, select: { revokedAt: true, expiresAt: true, user: { select: { status: true } }, posDevice: { select: { revokedAt: true } } } })
  if (!s || s.revokedAt || s.expiresAt <= new Date() || s.posDevice?.revokedAt || s.user.status !== 'ACTIVE') return false
  return may(accessOf(await holderOf(db, who.userId), await allPermissions(db), new Date()), permission, branchId)
}
