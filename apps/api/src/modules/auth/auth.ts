import { randomInt } from 'node:crypto'
import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { context, route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Limits, Strict } from '../../limits.ts'
import { post } from '../../mail.ts'
import { clean, wrong } from '../../text.ts'
import { record } from '../../audit.ts'
import { customer } from '../access/access.ts'
import { ACCESS_SECONDS, checkPassword, hashPassword, hmac, isObvious, KeyRing, makeAccess, makeTicket, newToken, readTicket, same, sha256, type Keys } from './secrets.ts'

const DAY = 86_400_000, HOUR = 3_600
type Purpose = 'VERIFY_CONTACT' | 'PASSWORD_RESET' | 'GUEST_CHECKOUT' | 'SIGN_IN' | 'DELETE_ACCOUNT'
/** What the app asks everybody before the code, so that nothing shows whether an address is known. */
type Profile = { fullName: string; phone: string; acceptedTerms: true; marketingOptIn?: boolean }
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

/** The code comes first, so that the notice on a phone shows it. The two marks keep it whole and in its place when the mailbox runs from right to left. */
const codeLine = (code: string, en: string, ar: string) => `\u2066${code}\u2069 · ${en} · ${ar}`
const letters: Record<Purpose, (code: string) => { subject: string; en: string; ar: string }> = {
  VERIFY_CONTACT: (c) => ({ subject: codeLine(c, 'your Habibizza code', 'رمزك في حبيبيتزا'), en: `Your code is ${c}. It works for 10 minutes. If you did not ask for it, do nothing.`, ar: `رمزك هو ${c}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة.` }),
  PASSWORD_RESET: (c) => ({ subject: codeLine(c, 'code for a new password', 'رمز لكلمة مرور جديدة'), en: `Your code for a new password is ${c}. It works for 10 minutes. If you did not ask for it, do nothing: your password stays the same.`, ar: `رمز تغيير كلمة المرور هو ${c}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة وستبقى كلمة مرورك كما هي.` }),
  GUEST_CHECKOUT: (c) => ({ subject: codeLine(c, 'code to order', 'رمز إتمام الطلب'), en: `Your code to finish the order is ${c}. It works for 10 minutes.`, ar: `رمز إتمام الطلب هو ${c}. صالح لمدة 10 دقائق.` }),
  SIGN_IN: (c) => ({ subject: codeLine(c, 'code to sign in', 'رمز تسجيل الدخول'), en: `Your code to sign in is ${c}. It works for 10 minutes. Give it to nobody. If you did not ask for it, do nothing.`, ar: `رمز تسجيل الدخول هو ${c}. صالح لمدة 10 دقائق. لا تعطه لأحد. إذا لم تطلبه، تجاهل هذه الرسالة.` }),
  DELETE_ACCOUNT: (c) => ({ subject: codeLine(c, 'code to delete your account', 'رمز حذف حسابك'), en: `Your code to delete your Habibizza account is ${c}. It works for 10 minutes. If you did not ask for it, do nothing: your account stays.`, ar: `رمز حذف حسابك في حبيبيتزا هو ${c}. صالح لمدة 10 دقائق. إذا لم تطلبه، تجاهل هذه الرسالة وسيبقى حسابك.` }),
}

const codeHash = (keys: Keys, purpose: Purpose, email: string, code: string) => hmac(keys.codes, `${purpose} ${email} ${code}`).toString('hex')
/** Is this the newest code for that? Counts the try. `spendCode` then uses it up, inside the change that it allows. */
export async function checkCode(db: Database, keys: Keys, purpose: Purpose, email: string, code: string) {
  const row = await db.apart.verificationCode.findFirst({ where: { destination: email, purpose }, orderBy: { id: 'desc' } })
  if (!row || row.consumedAt) throw new DomainError('CODE_INVALID')
  if (row.expiresAt <= new Date()) throw new DomainError('CODE_EXPIRED')
  // Counted first and outside the transaction, so that many tries at once are still only five.
  const { count } = await db.apart.verificationCode.updateMany({ where: { id: row.id, attempts: { lt: 5 }, consumedAt: null }, data: { attempts: { increment: 1 } } })
  if (!count || !same(Buffer.from(row.codeHash), Buffer.from(codeHash(keys, purpose, email, code)))) throw new DomainError('CODE_INVALID')
  return row
}
export async function spendCode(tx: Tx, id: string) {
  const { count } = await tx.verificationCode.updateMany({ where: { id, consumedAt: null }, data: { consumedAt: new Date() } })
  if (!count) throw new DomainError('CODE_INVALID')
}
/** One change at a time for an address or a number, also when there is no account yet that could be locked. */
const hold = (tx: Tx, contact: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`account ${contact}`}, 0))`
/** A number that somebody else has is left out without a word; it can never be used to find out who is a customer, or to reach their account. */
const freePhone = async (tx: Tx, phone: string, email: string) => { await hold(tx, phone); return (await tx.user.findFirst({ where: { phone, NOT: { email } }, select: { id: true } })) ? null : phone }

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
      // Whoever confirms the address in this moment is waited for: their account must not get the password of this try.
      await hold(tx, email)
      const old = await tx.user.findUnique({ where: { email } })
      if (old && (old.emailVerifiedAt || old.kind === 'STAFF')) {
        await post(this.db, this.keys, { to: email, subject: 'You already have an account · لديك حساب بالفعل', en: 'Somebody tried to make a Habibizza account with your address. You already have one: sign in, or ask for a new password.', ar: 'حاول شخص إنشاء حساب في حبيبيتزا بعنوانك. لديك حساب بالفعل: سجّل الدخول أو اطلب كلمة مرور جديدة.' })
        return
      }
      const data = { fullName, phone: await freePhone(tx, body.phone, email), passwordHash, marketingOptIn: body.marketingOptIn ?? false }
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
    await this.db.q.verificationCode.create({ data: { id: newId(), userId, channel: 'EMAIL', purpose, destination: email, codeHash: codeHash(this.keys, purpose, email, code), expiresAt: new Date(Date.now() + 600_000) } })
    if (send) await post(this.db, this.keys, { to: email, ...letters[purpose](code) })
  }

  async askCode({ body }: Input<{ channel: 'EMAIL' | 'PHONE'; destination: string; purpose: Purpose }>) {
    // The owner wants no text messages, so there is nobody who could send one.
    if (body.channel !== 'EMAIL') throw wrong('channel', 'notAvailable')
    const email = lower(body.destination)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw wrong('destination', 'email')
    await this.mayAsk(email)
    await this.db.transaction(async (tx) => {
      const u = await tx.user.findUnique({ where: { email } }), known = u?.status === 'ACTIVE', staff = u?.kind === 'STAFF'
      const send = { GUEST_CHECKOUT: true, SIGN_IN: !u || (known && !staff), PASSWORD_RESET: known, VERIFY_CONTACT: known && !u.emailVerifiedAt, DELETE_ACCOUNT: known && !staff }[body.purpose]
      if (body.purpose === 'SIGN_IN' && known && staff) await post(this.db, this.keys, { to: email, subject: 'This address belongs to the staff · هذا العنوان لحساب موظف', en: 'Somebody asked for a code to sign in to the Habibizza app with your address. It belongs to a staff account, which signs in on the dashboard. To order as a customer, use another address.', ar: 'طلب شخص رمزًا لتسجيل الدخول إلى تطبيق حبيبيتزا بعنوانك. هذا العنوان لحساب موظف يسجّل الدخول من لوحة الموظفين. للطلب من التطبيق، استخدم عنوانًا آخر.' })
      await this.sendCode(body.purpose, email, known ? u.id : null, send)
    })
    return { status: 'ACCEPTED' }
  }

  async confirmCode({ body }: Input<{ destination: string; purpose: Exclude<Purpose, 'DELETE_ACCOUNT'>; code: string; profile?: Profile }>) {
    const email = lower(body.destination)
    if (body.purpose === 'SIGN_IN') return this.signIn(email, body.code, body.profile)
    const row = await checkCode(this.db, this.keys, body.purpose, email, body.code)
    return this.db.transaction(async (tx) => {
      await hold(tx, email)
      await spendCode(tx, row.id)
      if (body.purpose === 'GUEST_CHECKOUT') return { verified: true, ticket: makeTicket(this.keys, 'contact', HOUR / 2, { email }) }
      const u = row.userId ? await tx.user.findFirst({ where: { id: row.userId, email, status: 'ACTIVE' } }) : null
      if (!u) throw new DomainError('CODE_INVALID')
      if (body.purpose === 'VERIFY_CONTACT') { await tx.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } }); return { verified: true } }
      return { verified: true, ticket: makeTicket<PasswordTicket>(this.keys, 'password', 600, { userId: u.id, mark: markOf(u.passwordHash) }) }
    })
  }

  /** The code proves the address and nothing else (ADR-029). A new address becomes an account here and not before. */
  private async signIn(email: string, code: string, profile: Profile | undefined) {
    // Asked of everybody and looked at first: missing details say nothing about the address.
    if (!profile) throw wrong('profile', 'required')
    const fullName = personName(profile.fullName), marketingOptIn = profile.marketingOptIn ?? false
    await this.limits.hit('login-CUSTOMER', this.ip, 30, 900)
    const row = await checkCode(this.db, this.keys, 'SIGN_IN', email, code)
    return this.db.transaction(async (tx) => {
      await hold(tx, email)
      await spendCode(tx, row.id)
      const old = await tx.user.findUnique({ where: { email } }), phone = await freePhone(tx, profile.phone, email), emailVerifiedAt = new Date()
      if (old && (old.kind !== 'CUSTOMER' || old.status !== 'ACTIVE')) throw new DomainError('CODE_INVALID')
      if (old?.emailVerifiedAt) {
        // What the person has already told us stays; only what is missing is taken from here.
        if (!old.fullName || !old.phone) await tx.user.update({ where: { id: old.id }, data: { fullName: old.fullName ?? fullName, phone: old.phone ?? phone } })
      } else if (old) {
        // Nobody has proved that the earlier try was theirs: its password, details and devices go.
        await tx.user.update({ where: { id: old.id }, data: { fullName, phone, marketingOptIn, emailVerifiedAt, passwordHash: null } })
        await endSessions(this.db, old.id, 'PASSWORD_CHANGED')
        if (old.passwordHash) await record(this.db, { action: 'password.changed', entity: 'user', entityId: old.id, by: 'CUSTOMER' })
      }
      const userId = old?.id ?? (await tx.user.create({ data: { id: newId(), email, fullName, phone, marketingOptIn, emailVerifiedAt } })).id
      return { verified: true, tokens: await this.open(tx, userId, email) }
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
      if (u.email && u.passwordHash) await post(this.db, this.keys, { to: u.email, subject: 'Your password was changed · تغيّرت كلمة مرورك', en: 'Your Habibizza password was changed and all devices were signed out. If this was not you, ask for a new password now.', ar: 'تغيّرت كلمة مرورك في حبيبيتزا وسجّلنا خروج كل الأجهزة. إذا لم يكن ذلك منك، اطلب كلمة مرور جديدة الآن.' })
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
    return this.db.transaction((tx) => this.open(tx, u.id, u.email))
  }
  /** The same session for a password and for a code. */
  private async open(tx: Tx, userId: string, email: string | null) {
    const sessionId = newId(), refreshToken = `${sessionId}.${newToken()}`, agent = context()?.agent
    const seen = await tx.session.findMany({ where: { userId }, select: { userAgent: true }, take: 200, orderBy: { id: 'desc' } })
    await tx.session.create({ data: { id: sessionId, userId, refreshTokenHash: sha256(refreshToken), deviceLabel: labelOf(agent), userAgent: agent ?? null, ipAddress: context()?.ip ?? null, expiresAt: new Date(Date.now() + 30 * DAY) } })
    if (email && seen.length && !seen.some((s) => s.userAgent === (agent ?? null))) await post(this.db, this.keys, { to: email, subject: 'New sign-in to your account · دخول جديد إلى حسابك', en: `Your account was opened on a new device: ${labelOf(agent)}. If this was not you, ask for a new password: that signs out every device.`, ar: `فُتح حسابك على جهاز جديد: ${labelOf(agent)}. إذا لم يكن ذلك منك، اطلب كلمة مرور جديدة: عندها نسجّل خروج كل الأجهزة.` })
    return this.tokens(userId, sessionId, refreshToken)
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
      if (s.user.email) await post(this.db, this.keys, { to: s.user.email, subject: 'We signed out one of your devices · سجّلنا خروج أحد أجهزتك', en: 'An old key of your account was used again. That can mean that somebody copied it, so we signed that device out. Sign in again, and choose a new password if you are not sure.', ar: 'استُخدم مفتاح قديم لحسابك مرة أخرى. قد يعني ذلك أن شخصًا نسخه، لذلك سجّلنا خروج ذلك الجهاز. سجّل الدخول من جديد، واختر كلمة مرور جديدة إن كان لديك أي شك.' })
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
