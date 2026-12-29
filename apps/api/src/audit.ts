import type { Prisma } from './generated/prisma/client.ts'
import type { Database } from './database.ts'
import { context } from './http.ts'
import { newId } from './ids.ts'

export type Entry = { action: string; entity: string; entityId?: string; branchId?: string; by?: 'CUSTOMER' | 'STAFF' | 'SYSTEM' | 'PROVIDER'; changes?: Prisma.InputJsonObject }
const personal = /(full|first|last|display|contact)_?name|phone|email|address|street|building|note|instruction|latitude|longitude|birth|password|\bpin$|joinCode|token|secret|hash|qr|^ip/i
/** The log lives longer than the person: it says that a phone number changed, not to which. What stands under a private field, like `from` and `to`, is private too. */
export const withoutPersonal = (value: unknown, hidden = false): Prisma.InputJsonValue => {
  if (Array.isArray(value)) return value.map((v) => withoutPersonal(v, hidden))
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutPersonal(v, hidden || personal.test(k))]))
  if (hidden && value !== null && value !== undefined && typeof value !== 'boolean') return '(hidden)'
  return (value ?? null) as Prisma.InputJsonValue
}
/** Who did what. Saved together with the change, or not at all. */
export async function record(db: Database, { action, entity, entityId, branchId, by, changes }: Entry) {
  if (!db.inTransaction) throw new Error(`The audit entry ${action} needs the transaction of its change`)
  const c = context()
  await db.q.auditLog.create({ data: { id: newId(), action, entityType: entity, entityId: entityId ?? null, branchId: branchId ?? null, actorType: by ?? c?.kind ?? (c?.userId ? 'STAFF' : 'SYSTEM'), actorUserId: c?.userId ?? null, requestId: c?.requestId ?? null, ipAddress: c?.ip ?? null, ...(changes ? { changes: withoutPersonal(changes) } : {}) } })
}
