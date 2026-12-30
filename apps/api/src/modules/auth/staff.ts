import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { context, route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Limits, Strict } from '../../limits.ts'
import { clean } from '../../text.ts'
import { me, branchFilter, mustBeIn } from '../access/access.ts'
import { accessOf, onlyIn } from '../access/access.rules.ts'
import { Auth, labelOf } from './auth.ts'
import { allPermissions, COOKIE, csrfOf, holderOf } from './identity.ts'
import { base32, checkPassword, hashPassword, KeyRing, makeTicket, newRecoveryCodes, newToken, newTotpSecret, readTicket, seal, sha256, stepOf, unseal } from './secrets.ts'

const HOUR = 3_600_000
type Challenge = { userId: string; secret?: string }
const wrong = () => new DomainError('INVALID_CREDENTIALS')
const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`
export const secretUse = (userId: string) => `totp ${userId}`

export class StaffAuth {
  private readonly db: Database
  private readonly ring: KeyRing
  private readonly limits: Limits
  private readonly auth: Auth
  constructor(db: Database, ring: KeyRing, limits: Limits, auth: Auth) { this.db = db; this.ring = ring; this.limits = limits; this.auth = auth }

  /** Step 1. The password alone opens nothing: the challenge is only good for step 2, for five minutes. */
  async login({ body }: Input<{ identifier: string; password: string }>) {
    const u = await this.auth.password('STAFF', body.identifier, body.password), enrolmentRequired = !u.mfaSecretEnc
    const secret = enrolmentRequired ? newTotpSecret() : undefined
    const challengeId = makeTicket<Challenge>(this.ring.keys, 'mfa', 300, { userId: u.id, ...(secret ? { secret: secret.toString('base64') } : {}) })
    return { challengeId, enrolmentRequired, otpauthUrl: secret ? `otpauth://totp/Habibizza:${encodeURIComponent(u.email ?? 'staff')}?secret=${base32(secret).toUpperCase()}&issuer=Habibizza` : null }
  }

  /** Step 2: the code of the authenticator app, or one of the ten recovery codes. */
  async mfa({ body }: Input<{ challengeId: string; code: string }>) {
    const t = readTicket<Challenge>(this.ring.keys, 'mfa', body.challengeId)
    if (t === 'late') throw new DomainError('CODE_EXPIRED')
    const u = t && await this.db.apart.user.findUnique({ where: { id: t.userId } })
    // A challenge to set up the app is worthless once an app is set up, or it could replace the real one.
    if (!u || u.status !== 'ACTIVE' || u.kind !== 'STAFF' || Boolean(t.secret) === Boolean(u.mfaSecretEnc)) throw new DomainError('CODE_INVALID')
    await this.limits.tries('mfa', u.id)
    const isApp = /^\d{6}$/.test(body.code), stored = t.secret ?? unseal(this.ring.keys, secretUse(u.id), u.mfaSecretEnc ?? '')
    if (!stored) throw new Error('The secret of an authenticator app cannot be opened')
    if (isApp) {
      const secret = Buffer.from(stored, 'base64'), step = stepOf(secret, body.code)
      if (step === undefined || !(await this.limits.first('totp', `${u.id} ${step}`, 300))) throw new DomainError('CODE_INVALID')
    } else {
      const hash = sha256(body.code), used = t.secret ? 0 : await this.db.apart.$executeRaw`UPDATE users SET recovery_code_hashes = array_remove(recovery_code_hashes, ${hash}::char(64)) WHERE id = ${u.id}::uuid AND ${hash}::char(64) = ANY(recovery_code_hashes)`
      if (!used) throw new DomainError('CODE_INVALID')
    }
    await this.limits.right('mfa', u.id)
    const recoveryCodes = t.secret ? newRecoveryCodes() : undefined
    const session = await this.db.transaction(async (tx) => {
      if (recoveryCodes && t.secret) {
        const { count } = await tx.user.updateMany({ where: { id: u.id, mfaSecretEnc: null }, data: { mfaSecretEnc: seal(this.ring.keys, secretUse(u.id), t.secret), recoveryCodeHashes: recoveryCodes.map(sha256) } })
        if (!count) throw new DomainError('CODE_INVALID')
        await record(this.db, { action: 'staff.authenticator_set', entity: 'user', entityId: u.id, by: 'STAFF' })
      }
      if (!isApp) await record(this.db, { action: 'staff.recovery_code_used', entity: 'user', entityId: u.id, by: 'STAFF' })
      return this.open(u.id, 8)
    })
    return { ...session, ...(recoveryCodes ? { recoveryCodes } : {}) }
  }

  private async open(userId: string, hours: number, posDeviceId?: string) {
    const token = newToken(), id = newId(), expiresAt = new Date(Date.now() + hours * HOUR), c = context()
    await this.db.q.session.create({ data: { id, userId, refreshTokenHash: sha256(token), posDeviceId: posDeviceId ?? null, deviceLabel: labelOf(c?.agent), userAgent: c?.agent ?? null, ipAddress: c?.ip ?? null, expiresAt } })
    await record(this.db, { action: posDeviceId ? 'staff.pin_sign_in' : 'staff.sign_in', entity: 'user', entityId: userId, by: 'STAFF' })
    c?.cookie?.(cookie(token, hours * 3_600))
    return { expiresAt: expiresAt.toISOString(), csrfToken: csrfOf(this.ring.keys, id) }
  }

  private device() { const d = context()?.device; if (!d) throw new DomainError('UNAUTHENTICATED'); return d }
  /** Who can sign in with a PIN on this tablet. */
  async people() {
    const { branchId } = this.device(), now = new Date(), all = await allPermissions(this.db)
    const rows = await this.db.q.user.findMany({ where: { kind: 'STAFF', status: 'ACTIVE', staffProfile: { pinHash: { not: null } } }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' }, take: 500 })
    const here = await Promise.all(rows.map(async (r) => onlyIn(accessOf(await holderOf(this.db, r.id), all, now), branchId).size > 0))
    return { items: rows.filter((_, i) => here[i]).map((r) => ({ id: r.id, fullName: r.fullName ?? '' })) }
  }
  async pin({ body }: Input<{ userId: string; pin: string }>) {
    const { id, branchId } = this.device(), p = await this.db.apart.staffProfile.findUnique({ where: { userId: body.userId }, include: { user: { select: { status: true, kind: true } } } })
    if (p?.pinHash) {
      // Counted before the PIN is looked at. After the fifth wrong one it is locked for 15 minutes, on every tablet.
      const counted = await this.db.apart.$executeRaw`
        UPDATE staff_profiles SET pin_failed_count = CASE WHEN pin_locked_until IS NULL THEN pin_failed_count + 1 ELSE 1 END,
          pin_locked_until = CASE WHEN pin_locked_until IS NULL AND pin_failed_count + 1 >= 5 THEN now() + interval '15 minutes' END
        WHERE user_id = ${body.userId}::uuid AND (pin_locked_until IS NULL OR pin_locked_until <= now())`
      if (!counted) throw new DomainError('ACCOUNT_LOCKED', { retryAfter: 900 })
    }
    const { ok } = await checkPassword(body.pin, p?.pinHash)
    if (!ok || !p || p.user.status !== 'ACTIVE' || p.user.kind !== 'STAFF') throw wrong()
    await this.db.apart.staffProfile.update({ where: { userId: body.userId }, data: { pinFailedCount: 0, pinLockedUntil: null } })
    if (!onlyIn(accessOf(await holderOf(this.db, body.userId), await allPermissions(this.db), new Date()), branchId).size) throw wrong()
    return this.db.transaction(() => this.open(body.userId, 12, id))
  }

  async who() {
    const m = me(), u = await this.db.q.user.findUniqueOrThrow({ where: { id: m.userId }, select: { fullName: true, staffShifts: { where: { endedAt: null }, take: 1, select: { id: true } } } })
    const branchIds = m.branches === 'everywhere' ? (await this.db.q.branch.findMany({ select: { id: true }, orderBy: { createdAt: 'asc' } })).map((b) => b.id) : [...m.branches]
    return { id: m.userId, fullName: u.fullName ?? '', homeScreen: m.homeScreen, branchIds, permissions: [...m.access.keys()], csrfToken: csrfOf(this.ring.keys, m.sessionId), onShift: u.staffShifts.length > 0 }
  }
  /** The first question of the dashboard. "Nobody" is a good answer: an error would stand in the console of every browser. */
  async session() { return { me: context()?.staff ? await this.who() : null } }
  async logout() {
    await this.db.q.session.update({ where: { id: me().sessionId }, data: { revokedAt: new Date(), revokedReason: 'SIGNED_OUT' } })
    context()?.cookie?.(cookie('', 0))
  }
  /** Only after a full sign-in, or somebody at an unlocked tablet could choose a new one. */
  async setPin({ body }: Input<{ pin: string }>) {
    const m = me()
    if (m.device) throw new DomainError('FORBIDDEN', { reason: 'SIGN_IN_AGAIN' })
    if (/^(\d)\1+$/.test(body.pin) || '01234567890'.includes(body.pin) || '09876543210'.includes(body.pin)) throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'pin', rule: 'tooCommon' }] })
    const pinHash = await hashPassword(body.pin)
    await this.db.transaction(async (tx) => {
      const data = { pinHash, pinFailedCount: 0, pinLockedUntil: null }
      await tx.staffProfile.upsert({ where: { userId: m.userId }, update: data, create: { userId: m.userId, jobTitle: 'Staff', ...data } })
      await record(this.db, { action: 'staff.pin_set', entity: 'user', entityId: m.userId })
    })
  }

  /** The token is shown once, as a QR code for the tablet. We only keep its hash. */
  async pair({ body }: Input<{ name: string; screen: 'ADMIN'; branchId: string; stationId?: string }>) {
    mustBeIn('devices.manage', body.branchId)
    if (body.stationId && !(await this.db.q.kitchenStation.findFirst({ where: { id: body.stationId, branchId: body.branchId } }))) throw new DomainError('NOT_FOUND')
    const pairingCode = newToken(), device = await this.db.transaction(async (tx) => {
      const d = await tx.posDevice.create({ data: { id: newId(), name: clean(body.name, 'name'), screen: body.screen, branchId: body.branchId, stationId: body.stationId ?? null, tokenHash: sha256(pairingCode) } })
      await record(this.db, { action: 'device.paired', entity: 'pos_device', entityId: d.id, branchId: d.branchId, changes: { screen: d.screen } })
      return d
    })
    return { device: shown(device), pairingCode }
  }
  async devices() {
    const branches = branchFilter('devices.manage')
    return { items: (await this.db.q.posDevice.findMany({ where: { revokedAt: null, ...(branches ? { branchId: { in: branches } } : {}) }, orderBy: { id: 'asc' } })).map(shown) }
  }
  /** Everybody who signed in on it is out at once. */
  async unpair({ params }: Input) {
    const d = await this.db.q.posDevice.findUnique({ where: { id: params['id'] ?? '' } })
    if (!d || d.revokedAt) throw new DomainError('NOT_FOUND')
    mustBeIn('devices.manage', d.branchId)
    await this.db.transaction(async (tx) => {
      await tx.posDevice.update({ where: { id: d.id }, data: { revokedAt: new Date() } })
      await tx.session.updateMany({ where: { posDeviceId: d.id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'DEVICE_REMOVED' } })
      await record(this.db, { action: 'device.unpaired', entity: 'pos_device', entityId: d.id, branchId: d.branchId })
    })
  }

  /** A second tap gives the shift that runs already. */
  async clockIn() {
    const m = me()
    return this.db.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${m.userId}::uuid FOR UPDATE`
      const open = await tx.staffShift.findFirst({ where: { userId: m.userId, endedAt: null } })
      if (open) return shift(open)
      const branchId = await this.workplace(m)
      return shift(await tx.staffShift.create({ data: { id: newId(), userId: m.userId, branchId } }))
    })
  }
  private async workplace(m: ReturnType<typeof me>) {
    const some = m.branches === 'everywhere' ? [] : [...m.branches]
    if (some.length === 1 && some[0]) return some[0]
    const home = (await this.db.q.staffProfile.findUnique({ where: { userId: m.userId }, select: { branchId: true } }))?.branchId
    const id = home ?? some[0] ?? (await this.db.q.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } }))?.id
    if (!id) throw new DomainError('NOT_FOUND')
    return id
  }
  async clockOut() {
    const { userId } = me()
    return this.db.transaction(async (tx) => {
      const last = await tx.staffShift.findFirst({ where: { userId }, orderBy: { startedAt: 'desc' } })
      if (!last) throw new DomainError('NOT_FOUND')
      return shift(last.endedAt ? last : await tx.staffShift.update({ where: { id: last.id }, data: { endedAt: new Date() } }))
    })
  }
}
const shown = (d: { id: string; name: string; screen: string; lastSeenAt: Date | null }) => ({ id: d.id, name: d.name, screen: d.screen, lastSeenAt: d.lastSeenAt?.toISOString() ?? null })
const shift = (s: { id: string; startedAt: Date; endedAt: Date | null }) => ({ id: s.id, startedAt: s.startedAt.toISOString(), endedAt: s.endedAt?.toISOString() ?? null })

for (const [i, part] of [Database, KeyRing, Limits, Auth].entries()) Inject(part)(StaffAuth, undefined, i)
Controller()(StaffAuth)
route(StaffAuth, 'login', 'POST /staff/auth/login', Strict())
route(StaffAuth, 'mfa', 'POST /staff/auth/mfa', Strict())
route(StaffAuth, 'pin', 'POST /staff/auth/pin', Strict(30))
route(StaffAuth, 'people', 'GET /staff/auth/people')
route(StaffAuth, 'logout', 'POST /staff/auth/logout')
route(StaffAuth, 'session', 'GET /staff/auth/session')
route(StaffAuth, 'who', 'GET /staff/me')
route(StaffAuth, 'setPin', 'PUT /staff/me/pin')
route(StaffAuth, 'pair', 'POST /staff/devices')
route(StaffAuth, 'devices', 'GET /staff/devices')
route(StaffAuth, 'unpair', 'DELETE /staff/devices/{id}')
route(StaffAuth, 'clockIn', 'POST /staff/shifts/clock-in')
route(StaffAuth, 'clockOut', 'POST /staff/shifts/clock-out')
