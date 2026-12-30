import { generateKeyPairSync, sign } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { newId } from '../../src/ids.ts'
import { hmac, KeyRing, makeAccess, readAccess, readTicket } from '../../src/modules/auth/secrets.ts'
import { PASSWORD, restaurant } from './people.ts'

let r: Awaited<ReturnType<typeof restaurant>>
beforeAll(async () => { r = await restaurant('base_customer') }, 60_000)
afterAll(() => r.app.close())
beforeEach(() => r.calm())
type Tokens = { accessToken: string; refreshToken: string }
const person = (email: string, more: object = {}) => ({ fullName: 'Maya Example', email, phone: '+96170000001', password: 'nine olives on a pizza', acceptedTerms: true, ...more })
const bearer = (t: { accessToken: string }) => ({ authorization: `Bearer ${t.accessToken}` })
const login = (identifier: string, password = PASSWORD, agent = 'Test iPhone') => r.ask<Tokens>('POST', '/auth/login', { identifier, password }, { 'user-agent': agent })
const letterTo = async (to: string, n = 1) => { await expect.poll(() => r.letters.filter((l) => l.to === to).length, { timeout: 8_000 }).toBeGreaterThanOrEqual(n); return r.letters.filter((l) => l.to === to)[n - 1] }
const codeFor = async (to: string, n = 1) => /\d{6}/.exec((await letterTo(to, n))?.en ?? '')?.[0] ?? ''
const other = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')

describe('AC-01 making an account', () => {
  it('needs the code from the letter, then it works on two devices', async () => {
    const email = 'maya@example.com'
    expect(await r.ask('POST', '/auth/register', person(' Maya@Example.com '.trim()))).toMatchObject({ status: 200, json: { status: 'VERIFICATION_SENT' } })
    expect(await login(email, 'nine olives on a pizza')).toMatchObject({ code: 'INVALID_CREDENTIALS', details: { emailNotVerified: true } })
    const letter = await letterTo(email), code = await codeFor(email)
    expect(letter?.ar).toContain(code)
    // First, and held together for a mailbox that runs from right to left.
    expect(letter?.subject).toBe(`\u2066${code}\u2069 · your Habibizza code · رمزك في حبيبيتزا`)
    expect(await r.ask('POST', '/auth/verification-codes/confirm', { destination: email, purpose: 'VERIFY_CONTACT', code })).toMatchObject({ status: 200, json: { verified: true } })
    // A code works once.
    expect((await r.ask('POST', '/auth/verification-codes/confirm', { destination: email, purpose: 'VERIFY_CONTACT', code })).code).toBe('CODE_INVALID')
    const phone = await login(email, 'nine olives on a pizza'), laptop = await login('+961 70 000 001', 'nine olives on a pizza', 'Test Windows')
    expect([phone.status, laptop.status]).toEqual([200, 200])
    expect(await r.ask('GET', '/me', undefined, bearer(phone.json))).toMatchObject({ status: 200, json: { email, phone: '+96170000001', emailVerified: true, fullName: 'Maya Example' } })
    const list = await r.ask<{ items: { id: string; deviceLabel: string; isCurrent: boolean }[] }>('GET', '/auth/sessions', undefined, bearer(phone.json)), away = list.json.items.find((s) => !s.isCurrent)
    expect(list.json.items.map((s) => s.deviceLabel).sort()).toEqual(['Windows', 'iPhone or iPad'])
    expect((await letterTo(email, 2))?.subject).toMatch(/^New sign-in to your account · [ء-ي]/)
    // Signing the laptop out works at once.
    expect((await r.ask('DELETE', `/auth/sessions/${away?.id}`, undefined, bearer(phone.json))).status).toBe(204)
    expect((await r.ask('GET', '/me', undefined, bearer(laptop.json))).code).toBe('SESSION_EXPIRED')
    expect((await r.ask('POST', '/auth/logout', undefined, bearer(phone.json))).status).toBe(204)
    expect((await r.ask('GET', '/me', undefined, bearer(phone.json))).code).toBe('SESSION_EXPIRED')
  })
  it('five wrong codes lock it, also when all come at once', async () => {
    const email = 'locked@example.com'
    await r.ask('POST', '/auth/register', person(email, { phone: '+96170000002' }))
    const code = await codeFor(email), confirm = (c: string) => r.ask('POST', '/auth/verification-codes/confirm', { destination: email, purpose: 'VERIFY_CONTACT', code: c })
    expect(new Set((await Promise.all(Array.from({ length: 12 }, () => confirm(other(code))))).map((x) => x.code))).toEqual(new Set(['CODE_INVALID']))
    expect((await confirm(code)).code).toBe('CODE_INVALID')
    expect((await r.prisma.verificationCode.findFirst({ where: { destination: email } }))?.attempts).toBe(5)
  })
  it('says the same for a known and an unknown address', async () => {
    const { email } = await r.customer(), boss = await r.staff('manager'), shape = async (path: string, body: object) => { const x = await r.ask(path === '/auth/login' ? 'POST' : 'POST', path, body); return [x.status, x.code, JSON.stringify(x.json.error ? x.details : x.json)] }
    for (const known of [email, boss.email]) expect(await shape('/auth/register', person(known, { phone: '+96170000003' }))).toEqual(await shape('/auth/register', person(`new-${known}`, { phone: '+96170000004' })))
    await r.calm()
    for (const purpose of ['VERIFY_CONTACT', 'PASSWORD_RESET']) {
      const [a, b] = [{ channel: 'EMAIL', destination: email, purpose }, { channel: 'EMAIL', destination: `no-${purpose.toLowerCase()}@example.com`, purpose }]
      expect(await shape('/auth/verification-codes', a)).toEqual(await shape('/auth/verification-codes', b))
      expect(await shape('/auth/verification-codes/confirm', { destination: a.destination, purpose, code: '000000' })).toEqual(await shape('/auth/verification-codes/confirm', { destination: b.destination, purpose, code: '000000' }))
      await r.calm()
    }
    expect(await shape('/auth/login', { identifier: email, password: 'wrong wrong wrong' })).toEqual(await shape('/auth/login', { identifier: 'nobody@example.com', password: 'wrong wrong wrong' }))
    // The owner of the address is told; a member of the staff keeps their account.
    expect((await letterTo(email))?.subject).toMatch(/^You already have an account · [ء-ي]/)
    expect((await r.prisma.user.findUnique({ where: { email: boss.email } }))?.fullName).not.toBe('Maya Example')
  })
  it('takes about the same time for a known and an unknown address', async () => {
    const { email } = await r.customer(), time = async (who: string) => { const t = performance.now(); await login(who, 'wrong wrong wrong'); return performance.now() - t }, known: number[] = [], unknown: number[] = []
    for (let i = 0; i < 5; i++) { await r.calm(); known.push(await time(email)); unknown.push(await time(`nobody${i}@example.com`)) }
    const middle = (l: number[]) => l.sort((a, b) => a - b)[2] ?? 0, ratio = middle(known) / middle(unknown)
    // Without the pretended check it would be about ten times.
    expect(ratio).toBeGreaterThan(1 / 3)
    expect(ratio).toBeLessThan(3)
  })
  it('refuses obvious passwords, missing terms, unknown fields and codes by phone', async () => {
    for (const password of ['1234567890', 'aaaaaaaaaaaa', 'Password123!', 'MayaExample1', 'pizzapizza']) expect(await r.ask('POST', '/auth/register', person('mayaexample@example.com', { password }))).toMatchObject({ status: 422, details: { fields: [{ field: 'password', rule: 'tooCommon' }] } })
    await r.calm()
    for (const more of [{ acceptedTerms: false }, { kind: 'STAFF' }, { roles: ['owner'] }, { emailVerifiedAt: '2027-01-01' }]) expect((await r.ask('POST', '/auth/register', person('x@example.com', more))).status).toBe(422)
    await r.calm()
    for (const fullName of ['   ', 'Maya\u0007']) expect((await r.ask('POST', '/auth/register', person('x@example.com', { fullName }))).code).toBe('VALIDATION_FAILED')
    expect((await r.ask('POST', '/auth/verification-codes', { channel: 'PHONE', destination: '+96170000001', purpose: 'VERIFY_CONTACT' })).status).toBe(422)
  })
  it('sends one code a minute to an address', async () => {
    const ask = () => r.ask('POST', '/auth/verification-codes', { channel: 'EMAIL', destination: 'slow@example.com', purpose: 'GUEST_CHECKOUT' })
    expect((await ask()).status).toBe(200)
    expect(await ask()).toMatchObject({ code: 'RATE_LIMITED' })
    const code = await codeFor('slow@example.com')
    const { ticket } = (await r.ask<{ ticket: string }>('POST', '/auth/verification-codes/confirm', { destination: 'slow@example.com', purpose: 'GUEST_CHECKOUT', code })).json, { keys } = r.app.get(KeyRing), now = Date.now()
    // BR-34: 30 minutes.
    const after = (minutes: number) => { const clock = vi.spyOn(Date, 'now').mockReturnValue(now + minutes * 60_000); try { return readTicket(keys, 'contact', ticket) } finally { clock.mockRestore() } }
    expect([after(29), after(31)]).toEqual([expect.objectContaining({ email: 'slow@example.com' }), 'late'])
  })
})

describe('signing in', () => {
  it('waits longer and longer after five wrong tries, and a new password by code opens it again', async () => {
    const { id, email } = await r.customer(), before = await login(email)
    const wrong = await Promise.all(Array.from({ length: 15 }, () => login(email, 'wrong wrong wrong')))
    expect(wrong.filter((x) => x.code === 'INVALID_CREDENTIALS').length).toBe(5)
    const locked = await login(email)
    expect(locked).toMatchObject({ status: 429, code: 'ACCOUNT_LOCKED' })
    expect(Number(locked.headers.get('retry-after'))).toBeLessThanOrEqual(60)
    // A minute later one more try is allowed, and a wrong one costs two minutes.
    await r.prisma.$executeRaw`UPDATE rate_limits SET expires_at = expires_at - interval '61 seconds' WHERE key LIKE 'wrong-login:%'`
    expect((await login(email, 'wrong wrong wrong')).code).toBe('INVALID_CREDENTIALS')
    expect(Number((await login(email)).headers.get('retry-after'))).toBeGreaterThan(100)

    // The waiting time stays; only the count of this one address goes.
    await r.prisma.rateLimit.deleteMany({ where: { NOT: { key: { startsWith: 'wrong-' } } } })
    await r.ask('POST', '/auth/verification-codes', { channel: 'EMAIL', destination: email, purpose: 'PASSWORD_RESET' })
    const { ticket } = (await r.ask<{ ticket: string }>('POST', '/auth/verification-codes/confirm', { destination: email, purpose: 'PASSWORD_RESET', code: await codeFor(email) })).json, change = (newPassword: string) => r.ask('POST', '/auth/password-reset', { ticket, newPassword })
    expect((await change('1234567890')).status).toBe(422)
    expect((await change('a much better one')).status).toBe(204)
    expect((await change('and once more here')).code).toBe('CODE_INVALID')
    expect((await r.ask('GET', '/me', undefined, bearer(before.json))).code).toBe('SESSION_EXPIRED')
    expect((await login(email)).code).toBe('INVALID_CREDENTIALS')
    expect((await login(email, 'a much better one')).status).toBe(200)
    expect(await r.prisma.auditLog.count({ where: { entityId: id, action: 'password.changed' } })).toBe(1)
  })
  it('refuses made-up and old access tokens', async () => {
    const { id, email } = await r.customer(), t = (await login(email)).json, sid = readAccess(r.keys, t.accessToken), session = typeof sid === 'object' ? sid.sessionId : ''
    const [head = '', body = '', mark = ''] = t.accessToken.split('.'), b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url'), me = (accessToken: string) => r.ask('GET', '/me', undefined, bearer({ accessToken }))
    expect((await me(makeAccess(r.keys, id, session, Date.now() - 901_000))).code).toBe('SESSION_EXPIRED')
    const thief = generateKeyPairSync('ed25519').privateKey, signed = `${head}.${body}.${sign(null, Buffer.from(`${head}.${body}`), thief).toString('base64url')}`
    const elsewhere = makeAccess({ ...r.keys, issuer: 'https://other.example' }, id, session)
    for (const bad of [signed, elsewhere, `${b64({ alg: 'none', kid: r.keys.jwt.id })}.${body}.`, `${b64({ alg: 'HS256', kid: r.keys.jwt.id })}.${body}.${mark}`, `${head}.${b64({ sub: newId(), sid: session, kind: 'CUSTOMER', exp: 9e9 })}.${mark}`, 'x', '..', t.refreshToken]) expect([bad.slice(0, 20), (await me(bad)).code]).toEqual([bad.slice(0, 20), 'UNAUTHENTICATED'])
    // The session of one person with the id of another.
    expect((await me(makeAccess(r.keys, (await r.customer()).id, session))).code).toBe('SESSION_EXPIRED')
    expect((await me(t.accessToken)).status).toBe(200)
  })
})

describe('signing in with a code (ADR-029)', () => {
  const profile = { fullName: 'Maya Example', phone: '+96170000050', acceptedTerms: true }
  const ask = (destination: string, purpose = 'SIGN_IN') => r.ask('POST', '/auth/verification-codes', { channel: 'EMAIL', destination, purpose })
  const confirm = (destination: string, code: string, more: object = { profile }) => r.ask<{ verified: boolean; tokens: Tokens }>('POST', '/auth/verification-codes/confirm', { destination, purpose: 'SIGN_IN', code, ...more })
  /** Asks, reads the newest letter and signs in. */
  const enter = async (email: string, more: object = {}) => {
    const before = r.letters.filter((l) => l.to === email).length
    expect(await ask(email)).toMatchObject({ status: 200, json: { status: 'ACCEPTED' } })
    return confirm(email, await codeFor(email, before + 1), { profile: { ...profile, ...more } })
  }
  const account = (email: string) => r.prisma.user.findUnique({ where: { email } })
  /** A code that we know although no letter was sent. */
  const plant = (email: string, purpose: 'SIGN_IN' | 'DELETE_ACCOUNT', code: string) => r.prisma.verificationCode.create({ data: { id: newId(), channel: 'EMAIL', purpose, destination: email, codeHash: hmac(r.keys.codes, `${purpose} ${email} ${code}`).toString('hex'), expiresAt: new Date(Date.now() + 600_000) } })

  it('makes the account with the right code and not before, with a normal session', async () => {
    const email = 'new-by-code@example.com'
    await ask(' New-By-Code@example.com '.trim())
    const code = await codeFor(email)
    expect((await letterTo(email))?.en).toContain('to sign in')
    expect(await account(email)).toBeNull()
    expect((await confirm(email, other(code))).code).toBe('CODE_INVALID')
    expect(await account(email)).toBeNull()
    const t = await confirm(email, code)
    expect(t).toMatchObject({ status: 200, json: { verified: true } })
    expect((await confirm(email, code)).code).toBe('CODE_INVALID')
    expect(await r.ask('GET', '/me', undefined, bearer(t.json.tokens))).toMatchObject({ json: { email, fullName: 'Maya Example', phone: profile.phone, emailVerified: true, phoneVerified: false } })
    expect((await r.ask<{ items: object[] }>('GET', '/auth/sessions', undefined, bearer(t.json.tokens))).json.items).toHaveLength(1)
    expect((await r.ask('POST', '/auth/refresh', { refreshToken: t.json.tokens.refreshToken })).status).toBe(200)
    // There is no password that could be guessed.
    expect((await account(email))?.passwordHash).toBeNull()
    expect((await login(email)).code).toBe('INVALID_CREDENTIALS')
  })
  it('says the same for a known, an unknown and a staff address', async () => {
    const { email } = await r.customer(), boss = await r.staff('manager'), seen = []
    for (const who of [email, boss.email, 'nobody-by-code@example.com']) {
      const a = await ask(who), again = await ask(who), wrong = await confirm(who, '000000'), bare = await confirm(who, '000000', {})
      seen.push([a.status, JSON.stringify(a.json), again.code, wrong.status, wrong.code, JSON.stringify(wrong.details), bare.status, JSON.stringify(bare.details)])
      await r.calm()
    }
    expect(seen[1]).toEqual(seen[0])
    expect(seen[2]).toEqual(seen[0])
    expect(seen[0]?.[2]).toBe('RATE_LIMITED')
    expect(seen[0]?.[6]).toBe(422)
  })
  it('leaves a confirmed account as it is, with its password', async () => {
    const { id, email } = await r.customer(), before = await r.prisma.user.findUniqueOrThrow({ where: { id } }), t = await enter(email, { fullName: 'Somebody Else', phone: '+96170000051', marketingOptIn: true })
    expect(t.status).toBe(200)
    expect(await r.prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ fullName: before.fullName, phone: before.phone ?? '+96170000051', marketingOptIn: before.marketingOptIn, passwordHash: before.passwordHash })
    expect((await login(email)).status).toBe(200)
  })
  it('never reaches an account by its phone number', async () => {
    const owner = await enter('has-the-number@example.com', { phone: '+96170000052' }), second = await enter('wants-the-number@example.com', { phone: '+96170000052' })
    expect(await r.ask('GET', '/me', undefined, bearer(second.json.tokens))).toMatchObject({ status: 200, json: { email: 'wants-the-number@example.com', phone: null } })
    expect(await r.ask('GET', '/me', undefined, bearer(owner.json.tokens))).toMatchObject({ json: { email: 'has-the-number@example.com', phone: '+96170000052' } })
  })
  it('throws out whoever made an account with my address before me', async () => {
    const email = 'taken-before@example.com'
    await r.ask('POST', '/auth/register', person(email, { fullName: 'A Stranger', phone: '+96170000053' }))
    const old = await r.prisma.user.findUniqueOrThrow({ where: { email } }), session = await r.prisma.session.create({ data: { id: newId(), userId: old.id, refreshTokenHash: 'a'.repeat(64), expiresAt: new Date(Date.now() + 86_400_000) } })
    const theirs = { accessToken: makeAccess(r.keys, old.id, session.id) }
    await letterTo(email)
    await r.calm()
    const t = await enter(email, { phone: '+96170000054' })
    expect(await account(email)).toMatchObject({ id: old.id, fullName: 'Maya Example', phone: '+96170000054', passwordHash: null })
    expect((await login(email, 'nine olives on a pizza')).code).toBe('INVALID_CREDENTIALS')
    expect((await r.ask('GET', '/me', undefined, bearer(theirs))).code).toBe('SESSION_EXPIRED')
    expect((await r.ask('GET', '/me', undefined, bearer(t.json.tokens))).status).toBe(200)
  })
  it('a registration in the same moment cannot leave its password behind', async () => {
    for (let i = 0; i < 4; i++) {
      const email = `same-moment-${i}@example.com`
      await ask(email)
      const code = await codeFor(email)
      await r.calm()
      const [t, reg] = await Promise.all([confirm(email, code), r.ask('POST', '/auth/register', person(email, { phone: `+9617000006${i}` }))])
      expect([t.status, reg.status]).toEqual([200, 200])
      expect(await account(email)).toMatchObject({ passwordHash: null, emailVerifiedAt: expect.any(Date) })
      await r.calm()
    }
  })
  it('does not open a staff account, not even with a right code', async () => {
    const boss = await r.staff('manager')
    await ask(boss.email)
    const letter = await letterTo(boss.email)
    expect(letter?.subject).toMatch(/^This address belongs to the staff · [ء-ي]/)
    expect(letter?.en).not.toMatch(/\d{6}/)
    // Counts like every other letter, so nobody can fill the mailbox with it.
    expect((await ask(boss.email)).code).toBe('RATE_LIMITED')
    await plant(boss.email, 'SIGN_IN', '123456')
    expect((await confirm(boss.email, '123456')).code).toBe('CODE_INVALID')
    const guest = await enter('not-staff@example.com', { phone: '+96170000055' })
    expect((await r.ask('GET', '/staff/me', undefined, bearer(guest.json.tokens))).status).toBe(401)
  })
  it('holds the limits: five tries, ten minutes, and only for its own purpose', async () => {
    const email = 'limits-by-code@example.com'
    await ask(email)
    const code = await codeFor(email)
    expect(new Set((await Promise.all(Array.from({ length: 12 }, () => confirm(email, other(code))))).map((x) => x.code))).toEqual(new Set(['CODE_INVALID']))
    expect((await confirm(email, code)).code).toBe('CODE_INVALID')
    expect(await account(email)).toBeNull()
    await r.calm()
    await plant(email, 'SIGN_IN', '222222')
    await r.prisma.verificationCode.updateMany({ where: { destination: email }, data: { expiresAt: new Date(Date.now() - 1) } })
    expect((await confirm(email, '222222')).code).toBe('CODE_EXPIRED')
    await plant(email, 'DELETE_ACCOUNT', '333333')
    expect((await confirm(email, '333333')).status).toBe(422)
    // A suspended account stays closed.
    const { id, email: stopped } = await r.customer()
    await r.prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } })
    await plant(stopped, 'SIGN_IN', '444444')
    expect((await confirm(stopped, '444444')).code).toBe('CODE_INVALID')
  })
  it('somebody without a password deletes the account with a fresh code', async () => {
    const email = 'goes-away@example.com', t = await enter(email, { phone: '+96170000056' }), remove = (body: object) => r.ask('DELETE', '/me', body, bearer(t.json.tokens))
    for (const body of [{}, { password: PASSWORD, code: '123456' }]) expect((await remove(body)).code).toBe('VALIDATION_FAILED')
    expect((await remove({ password: '' })).code).toBe('INVALID_CREDENTIALS')
    await r.calm()
    await plant(email, 'SIGN_IN', '555555')
    expect((await remove({ code: '555555' })).code).toBe('CODE_INVALID')
    const before = r.letters.filter((l) => l.to === email).length
    await ask(email, 'DELETE_ACCOUNT')
    const letter = await letterTo(email, before + 1), code = /\d{6}/.exec(letter?.en ?? '')?.[0] ?? ''
    expect(letter?.en).toContain('to delete your Habibizza account')
    expect((await remove({ code: other(code) })).code).toBe('CODE_INVALID')
    expect((await remove({ code })).status).toBe(200)
    expect(await account(email)).toBeNull()
    expect((await r.ask('GET', '/me', undefined, bearer(t.json.tokens))).code).toBe('SESSION_EXPIRED')
  })
})

describe('AC-15 renewing in the background', () => {
  const renew = (refreshToken: string) => r.ask<Tokens>('POST', '/auth/refresh', { refreshToken })
  it('a repeat gets the same answer, also many at once', async () => {
    const { email } = await r.customer(), first = (await login(email)).json, many = await Promise.all(Array.from({ length: 8 }, () => renew(first.refreshToken)))
    expect(new Set(many.map((x) => x.json.refreshToken)).size).toBe(1)
    expect(many[0]?.json.refreshToken).not.toBe(first.refreshToken)
    expect((await r.ask('GET', '/me', undefined, bearer(many[0]?.json ?? first))).status).toBe(200)
  })
  it('an old token after 31 seconds ends the session and tells the person', async () => {
    const { id, email } = await r.customer(), first = (await login(email)).json, second = (await renew(first.refreshToken)).json
    await r.prisma.session.updateMany({ where: { userId: id }, data: { rotatedAt: new Date(Date.now() - 31_000) } })
    expect(await renew(first.refreshToken)).toMatchObject({ status: 401, code: 'TOKEN_REUSED' })
    expect((await renew(second.refreshToken)).code).toBe('SESSION_EXPIRED')
    expect((await r.ask('GET', '/me', undefined, bearer(second))).code).toBe('SESSION_EXPIRED')
    expect((await letterTo(email))?.subject).toMatch(/^We signed out one of your devices · [ء-ي]/)
  })
  it('ends after 180 days however often it is used, and when the account is stopped', async () => {
    const { id, email } = await r.customer(), first = (await login(email)).json, born = new Date(Date.now() - 179 * 86_400_000)
    await r.prisma.session.updateMany({ where: { userId: id }, data: { createdAt: born } })
    const second = (await renew(first.refreshToken)).json
    expect((await r.prisma.session.findFirst({ where: { userId: id } }))?.expiresAt).toEqual(new Date(born.getTime() + 180 * 86_400_000))
    await r.prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } })
    expect((await renew(second.refreshToken)).code).toBe('SESSION_EXPIRED')
    expect((await login(email)).code).toBe('INVALID_CREDENTIALS')
  })
  it('a token that never existed is only refused', async () => expect((await renew(`${newId()}.nothing`)).code).toBe('SESSION_EXPIRED'))
})

describe('my own account', () => {
  it('nobody reaches the sessions of somebody else, or fields that are not theirs to change', async () => {
    const [a, b] = [await r.customer(), await r.customer()], ta = (await login(a.email)).json, tb = (await login(b.email)).json
    const theirs = (await r.ask<{ items: { id: string }[] }>('GET', '/auth/sessions', undefined, bearer(tb))).json.items[0]?.id
    expect((await r.ask('DELETE', `/auth/sessions/${theirs}`, undefined, bearer(ta))).code).toBe('NOT_FOUND')
    expect((await r.ask('GET', '/me', undefined, bearer(tb))).status).toBe(200)
    for (const field of ['id', 'email', 'status', 'kind', 'passwordHash', 'emailVerified']) expect((await r.ask('PATCH', '/me', { [field]: 'x' }, bearer(ta))).status).toBe(422)
    expect(await r.ask('PATCH', '/me', { fullName: 'New Name', locale: 'ar' }, bearer(ta))).toMatchObject({ status: 200, json: { fullName: 'New Name', locale: 'ar' } })
  })
  it('a phone that changes hands belongs to the new person', async () => {
    const [a, b] = [await r.customer(), await r.customer()], body = { pushToken: 'push-1', platform: 'ios', appVersion: '1.0' }
    for (const x of [a, b]) expect((await r.ask('POST', '/me/devices', body, bearer((await login(x.email)).json))).status).toBe(204)
    expect(await r.prisma.device.findMany({ select: { userId: true } })).toEqual([{ userId: b.id }])
  })
  it('gives a copy of the data by letter, once a day', async () => {
    const { email } = await r.customer(), t = bearer((await login(email)).json)
    expect((await r.ask('POST', '/me/export', undefined, t)).status).toBe(200)
    expect((await r.ask('POST', '/me/export', undefined, t)).code).toBe('RATE_LIMITED')
    const link = /\/copy\/\S+/.exec((await letterTo(email))?.en ?? '')?.[0] ?? '', root = r.base.replace('/v1', ''), res = await fetch(root + link)
    expect([res.status, res.headers.get('content-disposition')?.startsWith('attachment')]).toEqual([200, true])
    const text = await res.text()
    expect(text).toContain(email)
    expect(text).not.toMatch(/argon2|hash/i)
    expect((await fetch(`${root}${link.slice(0, -3)}AAA`)).status).toBe(404)
  })
  it('is deleted with the password, but not while an order runs', async () => {
    const { id, email } = await r.customer(), t = bearer((await login(email)).json), remove = (password: string) => r.ask('DELETE', '/me', { password }, t)
    const order = await r.prisma.order.create({ data: { id: newId(), userId: id, branchId: r.A, status: 'PREPARING', fulfilment: 'PICKUP', source: 'APP', paymentMethod: 'CASH_ON_PICKUP', contactName: 'Lina Example', contactPhone: '+96100000002', contactEmail: email, currency: 'USD', currencyExponent: 2, subtotalMinor: 1_000, totalMinor: 1_000 } })
    expect((await remove('wrong wrong wrong')).code).toBe('INVALID_CREDENTIALS')
    expect((await remove(PASSWORD)).code).toBe('ORDER_IN_PROGRESS')
    await r.prisma.order.update({ where: { id: order.id }, data: { status: 'DELIVERED' } })
    expect((await remove(PASSWORD)).status).toBe(200)
    expect((await r.ask('GET', '/me', undefined, t)).code).toBe('SESSION_EXPIRED')
    expect(await r.prisma.user.findUnique({ where: { id } })).toMatchObject({ status: 'DELETED', email: null, phone: null, fullName: null, passwordHash: null })
    expect(await r.prisma.order.findUnique({ where: { id: order.id } })).toMatchObject({ contactName: null, contactPhone: null, contactEmail: null, totalMinor: 1_000n })
    expect((await login(email)).code).toBe('INVALID_CREDENTIALS')
  })
  it('no code, address or password stands readable in the database or the log', async () => {
    const email = 'secret-place@example.com'
    await r.ask('POST', '/auth/register', person(email, { phone: '+96170000099' }))
    const quick = 'secret-code@example.com'
    await r.ask('POST', '/auth/verification-codes', { channel: 'EMAIL', destination: quick, purpose: 'SIGN_IN' })
    const signIn = await codeFor(quick)
    await r.ask('POST', '/auth/verification-codes/confirm', { destination: quick, purpose: 'SIGN_IN', code: signIn, profile: { fullName: 'Quiet Person', phone: '+96170000098', acceptedTerms: true } })
    const code = await codeFor(email), jobs = JSON.stringify(await r.prisma.outboxEvent.findMany({ select: { payload: true, lastError: true } })), log = JSON.stringify(r.lines), codes = JSON.stringify(await r.prisma.verificationCode.findMany({ select: { codeHash: true } }))
    for (const text of [jobs, log, codes, JSON.stringify(await r.prisma.auditLog.findMany({ select: { changes: true } }))]) for (const hidden of [email, code, 'nine olives', quick, signIn, 'Quiet Person']) expect(text.includes(hidden)).toBe(false)
  })
})
