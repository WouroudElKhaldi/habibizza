import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import type { Person, Request, SignIn } from '../../http.ts'
import type { Operation } from '../../contract.ts'
import { accessOf, alsoWith, branchesOf, isOwner, may, needsFreshSignIn, onlyIn, type Holder } from '../access/access.rules.ts'
import { hmac, readAccess, same, sha256, type Keys } from './secrets.ts'

export const COOKIE = '__Host-staff'
export const csrfOf = (keys: Keys, sessionId: string) => hmac(keys.tickets, `csrf ${sessionId}`).toString('base64url')
const FRESH = 15 * 60_000
const header = (req: Request, name: string) => { const v = req.headers[name]; return typeof v === 'string' && v ? v : undefined }

/** Everything that decides what a member of the staff may do, read fresh: a change works with the next request. */
export const holderParts = { staffProfile: { select: { branchId: true } }, overrides: { select: { effect: true, expiresAt: true, permission: { select: { key: true } } } }, roles: { orderBy: { createdAt: 'asc' }, select: { branchId: true, role: { select: { key: true, homeScreen: true, permissions: { select: { permission: { select: { key: true } } } } } } } } } satisfies Prisma.UserSelect
export const holderFrom = (u: Prisma.UserGetPayload<{ select: typeof holderParts }>): Holder & { homeScreen: string } => ({
  home: u.staffProfile?.branchId ?? null, homeScreen: u.roles[0]?.role.homeScreen ?? 'ADMIN',
  grants: u.roles.map((r) => ({ key: r.role.key, branchId: r.branchId, permissions: r.role.permissions.map((p) => p.permission.key) })),
  exceptions: u.overrides.map((o) => ({ permission: o.permission.key, effect: o.effect, expiresAt: o.expiresAt })),
})
export const holderOf = async (db: Database, userId: string) => holderFrom(await db.q.user.findUniqueOrThrow({ where: { id: userId }, select: holderParts }))
export const allPermissions = async (db: Database) => (await db.q.permission.findMany({ select: { key: true } })).map((p) => p.key)

/** Finds out who asks. A customer token never opens a staff route and a staff cookie never a customer route: only what the contract names is looked at. */
export const identity = (db: Database, keys: Keys): SignIn => async (req, op) => {
  if (op.by.includes('customerToken')) {
    const given = /^Bearer (\S+)$/i.exec(header(req, 'authorization') ?? '')?.[1]
    if (given) return customer(db, keys, given)
  }
  if (op.by.includes('guestToken')) {
    const given = header(req, 'x-guest-token'), tokenHash = given && sha256(given), cart = tokenHash && await db.apart.cart.findUnique({ where: { guestTokenHash: tokenHash }, select: { id: true } })
    // The token that came with an order still finds it when the phone has started a new basket.
    const cartId = cart ? cart.id : tokenHash && (await db.apart.order.findUnique({ where: { trackingTokenHash: tokenHash }, select: { cartId: true } }))?.cartId
    if (cartId) return { who: `guest:${cartId}`, guestCartId: cartId }
    // Somebody new has no token yet: they get it with their first basket.
    if (op.name === 'POST /carts') return { who: `new guest:${req.ip ?? 'unknown'}` }
  }
  // Scanning again with the same phone leads back to the same party, so joining looks at the token too, but does not need one (BR-40).
  const joins = op.name === 'POST /tables/{qrToken}/join'
  if (joins || op.by.includes('tableGuestToken')) {
    const token = header(req, 'x-table-token'), g = token && await db.apart.tableGuest.findUnique({ where: { tokenHash: sha256(token) }, select: { id: true, sessionId: true, leftAt: true, session: { select: { status: true } } } })
    if (token && g && !g.leftAt && g.session.status !== 'CLOSED') return { who: `table:${g.id}`, table: { guestId: g.id, sessionId: g.sessionId, token } }
    if (g && !joins) throw new DomainError('SESSION_CLOSED')
    return undefined
  }
  if (op.by.includes('staffCookie')) return staff(db, keys, req, op)
  if (op.by.includes('deviceToken')) {
    const given = header(req, 'x-device-token'), d = given && await db.apart.posDevice.findUnique({ where: { tokenHash: sha256(given) } })
    if (!d || d.revokedAt) return undefined
    await db.apart.posDevice.update({ where: { id: d.id }, data: { lastSeenAt: new Date() } })
    return { who: `device:${d.id}`, device: { id: d.id, branchId: d.branchId } }
  }
  return undefined
}

async function customer(db: Database, keys: Keys, token: string): Promise<Person> {
  const t = readAccess(keys, token)
  // With this answer the app renews its token once in the background.
  if (t === 'late') throw new DomainError('SESSION_EXPIRED')
  if (!t) throw new DomainError('UNAUTHENTICATED')
  const s = await db.apart.session.findUnique({ where: { id: t.sessionId }, select: { userId: true, revokedAt: true, expiresAt: true, user: { select: { kind: true, status: true } } } })
  if (!s || s.userId !== t.userId || s.revokedAt || s.expiresAt <= new Date() || s.user.status !== 'ACTIVE' || s.user.kind !== 'CUSTOMER') throw new DomainError('SESSION_EXPIRED')
  return { who: `user:${t.userId}`, userId: t.userId, sessionId: t.sessionId, kind: 'CUSTOMER' }
}

async function staff(db: Database, keys: Keys, req: Request, op: Operation): Promise<Person | undefined> {
  const given = (header(req, 'cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (!given) return undefined
  const now = new Date(), s = await db.apart.session.findUnique({ where: { refreshTokenHash: sha256(given) }, include: { posDevice: true, user: { select: { kind: true, status: true } } } })
  if (!s || s.revokedAt || s.expiresAt <= now || s.posDevice?.revokedAt || s.user.status !== 'ACTIVE' || s.user.kind !== 'STAFF') {
    // Where nobody has to sign in, an old cookie is simply nobody.
    if (op.isPublic) return undefined
    throw new DomainError('SESSION_EXPIRED')
  }
  const changes = op.method !== 'GET'
  // Another website could make the browser send the cookie, but it cannot know this value.
  if (changes && !same(Buffer.from(header(req, 'x-csrf-token') ?? ''), Buffer.from(csrfOf(keys, s.id)))) throw new DomainError('FORBIDDEN')
  if (now.getTime() - s.lastUsedAt.getTime() > 60_000) await db.apart.session.update({ where: { id: s.id }, data: { lastUsedAt: now } })
  const h = await holderOf(db, s.userId), full = accessOf(h, await allPermissions(db), now), access = s.posDevice ? onlyIn(full, s.posDevice.branchId) : full
  if (op.permission && !may(access, op.permission) && !may(access, alsoWith[op.name] ?? op.permission)) throw new DomainError('FORBIDDEN')
  if (op.permission && changes && needsFreshSignIn.includes(op.permission) && (s.posDevice || now.getTime() - s.createdAt.getTime() > FRESH)) throw new DomainError('FORBIDDEN', { reason: 'SIGN_IN_AGAIN' })
  return { who: `user:${s.userId}`, userId: s.userId, sessionId: s.id, kind: 'STAFF', staff: { access, isOwner: isOwner(h), homeScreen: s.posDevice?.screen ?? h.homeScreen, branches: s.posDevice ? new Set([s.posDevice.branchId]) : branchesOf(h), ...(s.posDevice ? { device: s.posDevice.id } : {}) } }
}
