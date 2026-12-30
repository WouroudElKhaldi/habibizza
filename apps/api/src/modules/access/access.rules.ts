/** What a person may do and where, worked out from roles and personal exceptions. Pure, so that every rule has a test without a server. */
export type Grant = { key: string; branchId: string | null; permissions: readonly string[] }
export type Exception = { permission: string; effect: 'ALLOW' | 'DENY'; expiresAt: Date | null }
/** `home` is the branch of somebody who has only exceptions and no role yet. */
export type Holder = { grants: readonly Grant[]; exceptions: readonly Exception[]; home: string | null }
export type Where = 'everywhere' | ReadonlySet<string>
export type Access = ReadonlyMap<string, Where>

/** One menu, one look, one set of roles and settings for all branches: not for somebody who works in some of them. */
export const forAllBranches: readonly string[] = ['menu.manage', 'menu.price', 'media.upload', 'promotions.manage', 'looks.manage', 'looks.publish', 'roles.manage', 'settings.manage']
/** Routes with a second permission that opens them too (authorization-matrix.md): the till closes a table after the last payment. */
export const alsoWith: Readonly<Record<string, string>> = { 'GET /staff/table-sessions': 'payments.take', 'GET /staff/table-sessions/{id}': 'payments.take', 'POST /staff/table-sessions/{id}/guests': 'payments.take', 'POST /staff/table-sessions/{id}/close': 'payments.take' }
/** To change something with these, a PIN is not enough: a full sign-in within the last 15 minutes. */
export const needsFreshSignIn: readonly string[] = ['refunds.approve', 'roles.manage', 'settings.manage', 'staff.manage', 'devices.manage']

export const isOwner = (h: Holder) => h.grants.some((g) => g.key === 'owner')
export function branchesOf(h: Holder): Where {
  if (h.grants.some((g) => g.branchId === null)) return 'everywhere'
  const some = h.grants.flatMap((g) => g.branchId ?? [])
  return new Set(some.length ? some : h.home ? [h.home] : [])
}
export function accessOf(h: Holder, all: readonly string[], now: Date): Access {
  // No exception makes the owner smaller.
  if (isOwner(h)) return new Map(all.map((p) => [p, 'everywhere']))
  const out = new Map<string, Where>(), give = (p: string, where: Where) => {
    const old = out.get(p)
    if (!all.includes(p) || old === 'everywhere') return
    if (where === 'everywhere') out.set(p, where)
    else if (where.size && !forAllBranches.includes(p)) out.set(p, new Set([...(old ?? []), ...where]))
  }
  for (const g of h.grants) for (const p of g.permissions) give(p, g.branchId === null ? 'everywhere' : new Set([g.branchId]))
  const valid = h.exceptions.filter((e) => !e.expiresAt || e.expiresAt > now)
  for (const e of valid) if (e.effect === 'ALLOW') give(e.permission, branchesOf(h))
  // A personal "no" is stronger than every "yes".
  for (const e of valid) if (e.effect === 'DENY') out.delete(e.permission)
  return out
}
/** On a shared tablet a person works only in the branch of the tablet. */
export const onlyIn = (a: Access, branchId: string): Access => new Map([...a].flatMap(([p, where]): [string, Where][] => forAllBranches.includes(p) ? [[p, where]] : where === 'everywhere' || where.has(branchId) ? [[p, new Set([branchId])]] : []))

export const may = (a: Access, permission: string, branchId?: string) => { const where = a.get(permission); return where !== undefined && (where === 'everywhere' || branchId === undefined || where.has(branchId)) }
/** Is everything in `small` also in `big`? */
export const covers = (big: Access, small: Access) => [...small].every(([p, where]) => { const mine = big.get(p); return mine === 'everywhere' || (mine !== undefined && where !== 'everywhere' && [...where].every((b) => mine.has(b))) })
/** What `after` allows and `before` did not. */
const added = (before: Access, after: Access): Access => new Map([...after].flatMap(([p, where]): [string, Where][] => {
  const old = before.get(p)
  if (old === 'everywhere') return []
  if (where === 'everywhere' || !old) return [[p, where]]
  const more = [...where].filter((b) => !old.has(b))
  return more.length ? [[p, new Set(more)]] : []
}))
/**
 * Nobody can give what they do not have. Taking away is allowed.
 * An exception can end by itself, so it is looked at now and right after each end: a "no" for one minute is a "yes" for later.
 */
export function mayGive(actor: Access, before: Holder, after: Holder, all: readonly string[], now: Date) {
  const moments = [now, ...[...before.exceptions, ...after.exceptions].flatMap((e) => e.expiresAt && e.expiresAt > now ? [e.expiresAt] : [])]
  return moments.every((m) => covers(actor, added(accessOf(before, all, m), accessOf(after, all, m))))
}
