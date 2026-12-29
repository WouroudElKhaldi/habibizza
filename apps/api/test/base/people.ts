import { seedBase } from '../../prisma/seed-base.ts'
import type { Extra } from '../../src/app.ts'
import { newId } from '../../src/ids.ts'
import type { Letter } from '../../src/mail.ts'
import { csrfOf } from '../../src/modules/auth/identity.ts'
import { hashPassword, KeyRing, newToken, seal, sha256 } from '../../src/modules/auth/secrets.ts'
import { secretUse } from '../../src/modules/auth/staff.ts'
import { freshDatabase } from './database.ts'
import { start } from './start.ts'

/** Known to every test. The secret of the authenticator app is the one from RFC 6238. */
export const PASSWORD = 'a pizza with 9 olives', SECRET = Buffer.from('12345678901234567890')
const made = hashPassword(PASSWORD)

/** The real server with roles, two branches and the letters it sends. */
export async function restaurant(name: string, extra: Extra = {}) {
  const letters: Letter[] = [], url = await freshDatabase(name), s = await start(url, { send: async (l) => { letters.push(l) }, ...extra }), db = s.db.apart, keys = s.app.get(KeyRing).keys
  await seedBase(db)
  const branch = (n: string) => ({ id: newId(), name: n, phone: '+96100000000', addressLine: 'Street 1', city: n, latitude: 33.9, longitude: 35.5, timezone: 'Asia/Beirut', isActive: true })
  const A = branch('Beirut'), B = branch('Tripoli')
  await db.restaurant.create({ data: { id: newId(), name: 'Habibizza', supportEmail: 'help@example.com', supportPhone: '+96100000000', currency: 'USD', currencyExponent: 2, termsUrl: 'https://example.com', privacyUrl: 'https://example.com', branches: { create: [A, B] } } })
  const roles = new Map((await db.role.findMany()).map((r) => [r.key, r.id])), role = (key: string) => { const id = roles.get(key); if (!id) throw new Error(key); return id }
  let n = 0
  const staff = async (key?: string, branchId: string | null = null, data: { mfa?: boolean } = {}) => {
    const id = newId(), email = `${key ?? 'nobody'}${++n}@example.com`
    await db.user.create({ data: { id, kind: 'STAFF', email, fullName: `Test ${n}`, passwordHash: await made, emailVerifiedAt: new Date(), mfaSecretEnc: data.mfa === false ? null : seal(keys, secretUse(id), SECRET.toString('base64')), staffProfile: { create: { jobTitle: key ?? 'none', branchId } }, ...(key ? { roles: { create: { id: newId(), roleId: role(key), branchId } } } : {}) } })
    return { id, email }
  }
  const customer = async () => {
    const id = newId(), email = `guest${++n}@example.com`
    await db.user.create({ data: { id, email, fullName: 'Lina Example', phone: `+9610000${String(n).padStart(4, '0')}`, passwordHash: await made, emailVerifiedAt: new Date() } })
    return { id, email }
  }
  /** Signed in without the steps before it. `minutes`: how long ago. */
  const cookie = async (userId: string, { minutes = 0, device }: { minutes?: number; device?: string } = {}) => {
    const id = newId(), token = newToken(), at = new Date(Date.now() - minutes * 60_000)
    await db.session.create({ data: { id, userId, refreshTokenHash: sha256(token), createdAt: at, lastUsedAt: at, expiresAt: new Date(Date.now() + 3_600_000), posDeviceId: device ?? null } })
    return { cookie: `__Host-staff=${token}`, 'x-csrf-token': csrfOf(keys, id) }
  }
  type Json = Record<string, unknown> & { error?: { code: string; details?: Record<string, unknown> } }
  const ask = async <T = Json>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => { const r = await s.call(method, path, body, headers); return { status: r.status, code: r.json.error?.code, details: r.json.error?.details as Record<string, unknown> | undefined, headers: r.headers, json: r.json as unknown as T } }
  const calm = () => db.rateLimit.deleteMany()
  return { ...s, url, prisma: db, keys, letters, A: A.id, B: B.id, role, staff, customer, cookie, ask, calm }
}
