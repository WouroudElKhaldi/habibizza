import { randomInt } from 'node:crypto'
import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { context, route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Limits, Strict } from '../../limits.ts'
import { post } from '../../mail.ts'
import { clean, wrong } from '../../text.ts'
import { record } from '../../audit.ts'
import { customer } from '../access/access.ts'
import { ACCESS_SECONDS, checkPassword, hashPassword, hmac, isObvious, KeyRing, makeAccess, makeTicket, newToken, readTicket, same, sha256 } from './secrets.ts'

const DAY = 86_400_000, HOUR = 3_600
type Purpose = 'VERIFY_CONTACT' | 'PASSWORD_RESET' | 'GUEST_CHECKOUT'
type Register = { fullName: string; email: string; phone: string; password: string; marketingOptIn?: boolean }
const lower = (email: string) => email.trim().toLowerCase()
/** Only spaces are no name. */
export const personName = (typed: string) => { const name = clean(typed, 'fullName'); if (!name) throw wrong('fullName', 'required'); return name }
/** Only the kind of device, for the list "Where I am signed in". */
export const labelOf = (agent = '') => /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'Mac' : /Linux/.test(agent) ? 'Linux' : 'Unknown device'
export const mustBeGood = (password: string, field: string, about: (string | null | undefined)[]) => { if (isObvious(password, about)) throw wrong(field, 'tooCommon') }
/** Ends sessions at once: every request looks at them. */
export const endSessions = (db: Database, userId: string, reason: string, except?: string) => db.q.session.updateMany({ where: { userId, revokedAt: null, ...(except ? { id: { not: except } } : {}) }, data: { revokedAt: new Date(), revokedReason: reason } })
export type PasswordTicket = { userId: string; mark: string }
/** Works once: it names the password that it replaces. */
export const markOf = (passwordHash: string | null) => sha256(`mark ${passwordHash ?? ''}`)

const letters: Record<Purpose, (code: string) => { subject: string; en: string; ar: string }> = {
  VERIFY_CONTACT: (c) => ({ subject: `${c} is your Habibizza code`, en: `Your code is ${c}. It works for 10 minutes. If you did not ask for it, do nothing.`, ar: `رمزك هو ${c}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة.` }),
  PASSWORD_RESET: (c) => ({ subject: `${c} is your code for a new password`, en: `Your code for a new password is ${c}. It works for 10 minutes. If you did not ask for it, do nothing: your password stays the same.`, ar: `رمز تغيير كلمة المرور هو ${c}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة وستبقى كلمة مرورك كما هي.` }),
  GUEST_CHECKOUT: (c) => ({ subject: `${c} is your code to order`, en: `Your code to finish the order is ${c}. It works for 10 minutes.`, ar: `رمز إتمام الطلب هو ${c}. صالح لمدة 10 دقائق.` }),
}

export class Auth {
  private readonly db: Database
  private readonly ring: KeyRing
  private readonly limits: Limits
  constructor(db: Database, ring: KeyRing, limits: Limits) { this.db = db; this.ring = ring; this.limits = limits }
  private get keys() { return this.ring.keys }
  private get ip() { return context()?.ip ?? 'unknown' }

  /** The answer is the same whether the address is known or not. The owner of a known address gets a letter about it. */
  async register({ body }: Input<Register>) {
    const email = lower(body.email)
    await this.limits.hit('register', this.ip, 5, HOUR)
    mustBeGood(body.password, 'password', [email, body.fullName])
    const fullName = personName(body.fullName)
    const passwordHash = await hashPassword(body.password)
    await this.mayAsk(email)
    await this.db.transaction(async (tx) => {
      const old = await tx.user.findUnique({ where: { email } })
      if (old && (old.emailVerifiedAt || old.kind === 'STAFF')) {
        await post(this.db, this.keys, { to: email, subject: 'You already have an account', en: 'Somebody tried to make a Habibizza account with your address. You already have one: sign in, or ask for a new password.', ar: 'حاول شخص إنشاء حساب في حبيبيتزا بعنوانك. لديك حساب بالفعل: سجّل الدخول أو اطلب كلمة مرور جديدة.' })
        return
      }
      // A number that somebody else has is left out without a word; it can never be used to find out who is a customer.
      const taken = await tx.user.findFirst({ where: { phone: body.phone, NOT: { email } }, select: { id: true } })
      const data = { fullName, phone: taken ? null : body.phone, passwordHash, marketingOptIn: body.marketingOptIn ?? false }
      // Nobody has proved that the old, unconfirmed try was theirs: the newest one counts.
      const user = old ? await tx.user.update({ where: { id: old.id }, data }) : await tx.user.create({ data: { id: newId(), email, ...data } })
      await this.sendCode('VERIFY_CONTACT', email, user.id)
    })
    return { status: 'VERIFICATION_SENT' }
  }

  private async mayAsk(email: string) {
    await this.limits.hit('codes-ip', this.ip, 20, HOUR)
    await this.limits.hit('codes', email, 5, HOUR)
    await this.limits.hit('code', email, 1, 60)
  }
  /** Without `userId` nothing is sent, but everything else looks the same from outside. */
  private async sendCode(purpose: Purpose, email: string, userId: string | null, send = true) {
    const code = String(randomInt(1_000_000)).padStart(6, '0')
    await this.db.q.verificationCode.updateMany({ where: { destination: email, purpose, consumedAt: null }, data: { consumedAt: new Date() } })
    await this.db.q.verificationCode.create({ data: { id: newId(), userId, channel: 'EMAIL', purpose, destination: email, codeHash: this.codeHash(purpose, email, code), expiresAt: new Date(Date.now() + 600_000) } })
    if (send) await post(this.db, this.keys, { to: email, ...letters[purpose](code) })
  }
  private codeHash(purpose: Purpose, email: string, code: string) { return hmac(this.keys.codes, `${purpose} ${email} ${code}`).toString('hex') }

  async askCode({ body }: Input<{ channel: 'EMAIL' | 'PHONE'; destination: string; purpose: Purpose }>) {
    // The owner wants no text messages, so there is nobody who could send one.
    if (body.channel !== 'EMAIL') throw wrong('channel', 'notAvailable')
    const email = lower(body.destination)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw wrong('destination', 'email')
    await this.mayAsk(email)
    await this.db.transaction(async (tx) => {
      const u = await tx.user.findUnique({ where: { email } }), known = u?.status === 'ACTIVE'
      const send = body.purpose === 'GUEST_CHECKOUT' || (known && (body.purpose === 'PASSWORD_RESET' || !u.emailVerifiedAt))
      await this.sendCode(body.purpose, email, known ? u.id : null, send)
    })
    return { status: 'ACCEPTED' }
  }

  async confirmCode({ body }: Input<{ destination: string; purpose: Purpose; code: string }>) {
    const email = lower(body.destination), row = await this.db.apart.verificationCode.findFirst({ where: { destination: email, purpose: body.purpose }, orderBy: { id: 'desc' } })
    if (!row || row.consumedAt) throw new DomainError('CODE_INVALID')
    if (row.expiresAt <= new Date()) throw new DomainError('CODE_EXPIRED')
    // Counted first and outside the transaction, so that many tries at once are still only five.
    const { count } = await this.db.apart.verificationCode.updateMany({ where: { id: row.id, attempts: { lt: 5 }, consumedAt: null }, data: { attempts: { increment: 1 } } })
    if (!count || !same(Buffer.from(row.codeHash), Buffer.from(this.codeHash(body.purpose, email, body.code)))) throw new DomainError('CODE_INVALID')
    return this.db.transaction(async (tx) => {
      const used = await tx.verificationCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } })
      if (!used.count) throw new DomainError('CODE_INVALID')
      if (body.purpose === 'GUEST_CHECKOUT') return { verified: true, ticket: makeTicket(this.keys, 'contact', HOUR / 2, { email }) }
      const u = row.userId ? await tx.user.findFirst({ where: { id: row.userId, email, status: 'ACTIVE' } }) : null
      if (!u) throw new DomainError('CODE_INVALID')
      if (body.purpose === 'VERIFY_CONTACT') { await tx.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } }); return { verified: true } }
      return { verified: true, ticket: makeTicket<PasswordTicket>(this.keys, 'password', 600, { userId: u.id, mark: markOf(u.passwordHash) }) }
    })
  }

  /** For a forgotten password and for the first one of a new member of the staff. */
  async setPassword({ body }: Input<{ ticket: string; newPassword: string }>) {
    await this.limits.hit('reset-ip', this.ip, 10, HOUR)
    const t = readTicket<PasswordTicket>(this.keys, 'password', body.ticket)
    if (t === 'late') throw new DomainError('CODE_EXPIRED')
    const u = t && await this.db.apart.user.findUnique({ where: { id: t.userId } })
    if (!u || u.status !== 'ACTIVE' || markOf(u.passwordHash) !== t.mark) throw new DomainError('CODE_INVALID')
    mustBeGood(body.newPassword, 'newPassword', [u.email, u.fullName])
    await this.limits.hit('reset', u.id, 3, HOUR)
    const passwordHash = await hashPassword(body.newPassword)
    await this.db.transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: u.id, status: 'ACTIVE', passwordHash: u.passwordHash }, data: { passwordHash, emailVerifiedAt: u.emailVerifiedAt ?? new Date() } })
      if (!count) throw new DomainError('CODE_INVALID')
      await endSessions(this.db, u.id, 'PASSWORD_CHANGED')
      await record(this.db, { action: 'password.changed', entity: 'user', entityId: u.id, by: u.kind })
      if (u.email && u.passwordHash) await post(this.db, this.keys, { to: u.email, subject: 'Your password was changed', en: 'Your Habibizza password was changed and all devices were signed out. If this was not you, ask for a new password now.', ar: 'تم تغيير كلمة مرورك في حبيبيتزا وتسجيل الخروج من كل الأجهزة. إذا لم تكن أنت، اطلب كلمة مرور جديدة الآن.' })
    })
    // Whoever tried to guess the password cannot keep its owner out.
    await this.limits.right('login', u.id)
  }

  /** Same time and same answer for a wrong password and an unknown person. Used by customers and staff. */
  async password(kind: 'CUSTOMER' | 'STAFF', identifier: string, password: string) {
    const id = identifier.trim(), where = id.includes('@') ? { email: lower(id) } : { phone: id.replace(/[\s()-]/g, '') }
    await this.limits.hit(`login-${kind}`, this.ip, 30, 900)
    const found = await this.db.apart.user.findUnique({ where: where as { email: string } }), u = found?.kind === kind && found.status === 'ACTIVE' ? found : null, who = u?.id ?? JSON.stringify(where)
    await this.limits.tries('login', who)
    const { ok, old } = await checkPassword(password, u?.passwordHash)
    if (!ok || !u) throw new DomainError('INVALID_CREDENTIALS')
    await this.limits.right('login', who)
    if (old) await this.db.apart.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(password) } })
    return u
  }

  async login({ body }: Input<{ identifier: string; password: string }>) {
    const u = await this.password('CUSTOMER', body.identifier, body.password)
    // Only somebody with the right password hears this. The app then asks for the code again.
    if (!u.emailVerifiedAt) throw new DomainError('INVALID_CREDENTIALS', { emailNotVerified: true })
    const sessionId = newId(), refreshToken = `${sessionId}.${newToken()}`, agent = context()?.agent
    await this.db.transaction(async (tx) => {
      const seen = await tx.session.findMany({ where: { userId: u.id }, select: { userAgent: true }, take: 200, orderBy: { id: 'desc' } })
      await tx.session.create({ data: { id: sessionId, userId: u.id, refreshTokenHash: sha256(refreshToken), deviceLabel: labelOf(agent), userAgent: agent ?? null, ipAddress: context()?.ip ?? null, expiresAt: new Date(Date.now() + 30 * DAY) } })
      if (u.email && seen.length && !seen.some((s) => s.userAgent === (agent ?? null))) await post(this.db, this.keys, { to: u.email, subject: 'New sign-in to your account', en: `Your account was opened on a new device: ${labelOf(agent)}. If this was not you, ask for a new password: that signs out every device.`, ar: `تم فتح حسابك على جهاز جديد: ${labelOf(agent)}. إذا لم تكن أنت، اطلب كلمة مرور جديدة: سيتم تسجيل الخروج من كل الأجهزة.` })
    })
    return this.tokens(u.id, sessionId, refreshToken)
  }
  private tokens(userId: string, sessionId: string, refreshToken: string) { return { accessToken: makeAccess(this.keys, userId, sessionId), expiresInSec: ACCESS_SECONDS, refreshToken } }

  /**
   * Every use gives a new token. The next one is worked out from the last with our key, so a repeat within 30 seconds gets the same answer although we only store hashes:
   * a phone that lost the answer is not signed out. Later than that, somebody else has the token.
   */
  async refresh({ body }: Input<{ refreshToken: string }>) {
    const given = body.refreshToken, hash = sha256(given), sessionId = given.split('.')[0] ?? '', next = `${sessionId}.${hmac(this.keys.tickets, `refresh ${given}`).toString('base64url')}`, now = new Date()
    const s = await this.db.apart.session.findFirst({ where: { OR: [{ refreshTokenHash: hash }, { previousTokenHash: hash }] }, include: { user: { select: { status: true, kind: true, email: true } } } })
    if (!s || s.user.kind !== 'CUSTOMER') throw new DomainError('SESSION_EXPIRED')
    await this.limits.hit('refresh', s.id, 30, 60)
    if (s.revokedAt || s.expiresAt <= now || s.user.status !== 'ACTIVE') throw new DomainError('SESSION_EXPIRED')
    if (s.refreshTokenHash === hash) {
      const until = new Date(Math.min(now.getTime() + 30 * DAY, s.createdAt.getTime() + 180 * DAY))
      const { count } = await this.db.apart.session.updateMany({ where: { id: s.id, refreshTokenHash: hash, revokedAt: null }, data: { refreshTokenHash: sha256(next), previousTokenHash: hash, rotatedAt: now, lastUsedAt: now, expiresAt: until } })
      // Zero: the same token came twice at once. The other one was quicker and made the same new token.
      const mine = count ? true : (await this.db.apart.session.findFirst({ where: { id: s.id, refreshTokenHash: sha256(next), revokedAt: null } })) !== null
      if (!mine) throw new DomainError('SESSION_EXPIRED')
      return this.tokens(s.userId, s.id, next)
    }
    if (s.refreshTokenHash === sha256(next) && s.rotatedAt && now.getTime() - s.rotatedAt.getTime() <= 30_000) return this.tokens(s.userId, s.id, next)
    await this.db.transaction(async (tx) => {
      const { count } = await tx.session.updateMany({ where: { id: s.id, revokedAt: null }, data: { revokedAt: now, revokedReason: 'TOKEN_REUSED' } })
      if (!count) return
      await record(this.db, { action: 'session.token_reused', entity: 'session', entityId: s.id, by: 'SYSTEM' })
      if (s.user.email) await post(this.db, this.keys, { to: s.user.email, subject: 'We signed out one of your devices', en: 'An old key of your account was used again. That can mean that somebody copied it, so we signed that device out. Sign in again, and choose a new password if you are not sure.', ar: 'تم استخدام مفتاح قديم لحسابك مرة أخرى. قد يعني ذلك أن شخصاً نسخه، لذلك سجّلنا خروج ذلك الجهاز. سجّل الدخول من جديد، واختر كلمة مرور جديدة إذا لم تكن متأكداً.' })
    })
    throw new DomainError('TOKEN_REUSED')
  }

  async logout() { await this.end(customer().sessionId) }
  async sessions() {
    const me = customer(), rows = await this.db.q.session.findMany({ where: { userId: me.userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastUsedAt: 'desc' }, take: 100 })
    return { items: rows.map((s) => ({ id: s.id, deviceLabel: s.deviceLabel, lastUsedAt: s.lastUsedAt.toISOString(), isCurrent: s.id === me.sessionId })) }
  }
  async endOne({ params }: Input) { await this.end(params['id'] ?? '') }
  private async end(id: string) {
    const { count } = await this.db.q.session.updateMany({ where: { id, userId: customer().userId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'SIGNED_OUT' } })
    if (!count) throw new DomainError('NOT_FOUND')
  }
}
for (const [i, part] of [Database, KeyRing, Limits].entries()) Inject(part)(Auth, undefined, i)
Controller()(Auth)
route(Auth, 'register', 'POST /auth/register', Strict())
route(Auth, 'login', 'POST /auth/login', Strict())
// Many guests share the address of the restaurant; `refresh` also counts for each session.
route(Auth, 'refresh', 'POST /auth/refresh', Strict(120))
route(Auth, 'logout', 'POST /auth/logout')
route(Auth, 'askCode', 'POST /auth/verification-codes', Strict())
route(Auth, 'confirmCode', 'POST /auth/verification-codes/confirm', Strict())
route(Auth, 'setPassword', 'POST /auth/password-reset', Strict())
route(Auth, 'sessions', 'GET /auth/sessions')
route(Auth, 'endOne', 'DELETE /auth/sessions/{id}')
