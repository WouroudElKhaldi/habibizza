import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { hashPassword, totp } from '../../src/modules/auth/secrets.ts'
import { createOwner } from '../../src/owner.ts'
import { PASSWORD, restaurant, SECRET } from './people.ts'

let r: Awaited<ReturnType<typeof restaurant>>, owner: { id: string; email: string }
beforeAll(async () => { r = await restaurant('base_staff'); owner = await r.staff('owner') }, 60_000)
afterAll(() => r.app.close())
beforeEach(() => r.calm())
const step = (n = 0) => Math.floor(Date.now() / 30_000) + n
const login = (identifier: string, password = PASSWORD) => r.ask<{ challengeId: string; enrolmentRequired: boolean; otpauthUrl: string | null }>('POST', '/staff/auth/login', { identifier, password })
const mfa = (challengeId: string, code: string) => r.ask<{ csrfToken: string; recoveryCodes?: string[] }>('POST', '/staff/auth/mfa', { challengeId, code })
const cookieOf = (x: { headers: Headers; json: { csrfToken: string } }) => ({ cookie: x.headers.get('set-cookie')?.split(';')[0] ?? '', 'x-csrf-token': x.json.csrfToken })
const linkTo = async (to: string, n = 1) => { const all = () => r.letters.filter((l) => l.to === to && l.en.includes('#')); await expect.poll(() => all().length, { timeout: 8_000 }).toBeGreaterThanOrEqual(n); return all()[n - 1]?.en.split('#')[1] ?? '' }
const input = (x: { email: string }, more: object = {}) => ({ fullName: 'Test Person', email: x.email, jobTitle: 'Job', ...more })
const access = (...roles: [string, string?][]) => ({ roles: roles.map(([k, branchId]) => ({ roleId: r.role(k), ...(branchId ? { branchId } : {}) })), overrides: [] as { permission: string; effect: string; expiresAt?: string }[] })
const base32 = (s: string) => { let bits = ''; for (const c of s.toLowerCase()) bits += 'abcdefghijklmnopqrstuvwxyz234567'.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))) }

describe('a new member of the staff', () => {
  it('gets a link, chooses a password, sets up the app and signs in', async () => {
    const boss = await r.cookie(owner.id), email = 'nour@example.com'
    const made = await r.ask<{ id: string; roles: unknown[] }>('POST', '/staff/people', input({ email }, { branchId: r.A }), boss)
    expect(made).toMatchObject({ status: 200, json: { email, roles: [] } })
    expect((await r.ask('POST', '/staff/people', input({ email }), boss)).details).toEqual({ fields: [{ field: 'email', rule: 'taken' }] })
    expect((await login(email)).code).toBe('INVALID_CREDENTIALS')
    const ticket = await linkTo(email), choose = () => r.ask('POST', '/auth/password-reset', { ticket, newPassword: 'olives and mushrooms' })
    expect([(await choose()).status, (await choose()).code]).toEqual([204, 'CODE_INVALID'])

    const one = await login(email, 'olives and mushrooms')
    expect(one.json.enrolmentRequired).toBe(true)
    const secret = base32(new URL(one.json.otpauthUrl ?? '').searchParams.get('secret') ?? '')
    expect((await mfa(one.json.challengeId, '000000')).code).toBe('CODE_INVALID')
    const two = await mfa(one.json.challengeId, totp(secret, step()))
    expect(two.json.recoveryCodes?.length).toBe(10)
    expect(two.headers.get('set-cookie')).toMatch(/^__Host-staff=[\w-]{43}; Path=\/; Max-Age=28800; Secure; HttpOnly; SameSite=Strict$/)
    // The first challenge could put another app in place of the real one.
    expect((await mfa(one.json.challengeId, totp(secret, step(1)))).code).toBe('CODE_INVALID')

    const me = cookieOf(two)
    expect((await r.ask('GET', '/staff/auth/session', undefined, me)).json).toMatchObject({ me: { fullName: 'Test Person', csrfToken: two.json.csrfToken } })
    expect((await r.ask('GET', '/staff/me', undefined, me)).json).toMatchObject({ fullName: 'Test Person', branchIds: [r.A], permissions: [], csrfToken: two.json.csrfToken })
    // Without a role nothing opens; with one it does, without signing in again.
    expect((await r.ask('GET', '/staff/people', undefined, me)).code).toBe('FORBIDDEN')
    expect((await r.ask('PUT', `/staff/people/${made.json.id}/access`, access(['manager', r.A]), boss)).status).toBe(200)
    expect((await r.ask('GET', '/staff/people', undefined, me)).status).toBe(200)

    // A recovery code works once and needs the password too.
    const code = two.json.recoveryCodes?.[3] ?? '', again = await login(email, 'olives and mushrooms')
    expect(again.json).toMatchObject({ enrolmentRequired: false, otpauthUrl: null })
    const both = await Promise.all([mfa(again.json.challengeId, code), mfa(again.json.challengeId, code)])
    expect(both.map((x) => x.status).sort()).toEqual([200, 422])
    expect((await r.ask('POST', '/staff/auth/logout', undefined, me)).status).toBe(204)
    expect((await r.ask('GET', '/staff/me', undefined, me)).code).toBe('SESSION_EXPIRED')
    expect((await r.ask('GET', '/staff/auth/session', undefined, me)).json).toEqual({ me: null })
  })
  it('a code of the app works once, and guessing is locked', async () => {
    const p = await r.staff('waiter', r.A), { challengeId } = (await login(p.email)).json, code = totp(SECRET, step())
    const both = await Promise.all([mfa(challengeId, code), mfa(challengeId, code)])
    expect(both.map((x) => x.status).sort()).toEqual([200, 422])
    await r.calm()
    const wrong = await Promise.all(Array.from({ length: 12 }, (_, i) => mfa(challengeId, String(i).padStart(6, '0'))))
    expect(wrong.filter((x) => x.code === 'CODE_INVALID').length).toBe(5)
    expect((await mfa(challengeId, totp(SECRET, step(1)))).code).toBe('ACCOUNT_LOCKED')
  })
  it('customers and staff have different doors', async () => {
    const guest = await r.customer(), p = await r.staff('waiter')
    expect((await login(guest.email)).code).toBe('INVALID_CREDENTIALS')
    expect((await r.ask('POST', '/auth/login', { identifier: p.email, password: PASSWORD })).code).toBe('INVALID_CREDENTIALS')
  })
})

describe('a staff session', () => {
  it('changes nothing without the CSRF token, and reads without it', async () => {
    const { cookie, 'x-csrf-token': token } = await r.cookie(owner.id), role = { name: 'X', homeScreen: 'ADMIN', permissions: [] }
    expect((await r.ask('GET', '/staff/roles', undefined, { cookie })).status).toBe(200)
    expect((await r.ask('POST', '/staff/roles', role, { cookie })).code).toBe('FORBIDDEN')
    expect((await r.ask('POST', '/staff/roles', role, { cookie, 'x-csrf-token': (await r.cookie(owner.id))['x-csrf-token'] })).code).toBe('FORBIDDEN')
    expect((await r.ask('POST', '/staff/roles', role, { cookie, 'x-csrf-token': token })).status).toBe(201)
  })
  it('needs a fresh sign-in for people, roles and settings, and says so', async () => {
    const old = await r.cookie(owner.id, { minutes: 16 }), p = await r.staff('waiter', r.A)
    expect((await r.ask('GET', '/staff/people', undefined, old)).status).toBe(200)
    expect(await r.ask('PATCH', `/staff/people/${p.id}`, input(p), old)).toMatchObject({ status: 403, details: { reason: 'SIGN_IN_AGAIN' } })
  })
  it('AC-20 a permission that is taken away stops the next request', async () => {
    const boss = await r.cookie(owner.id), p = await r.staff('manager'), me = await r.cookie(p.id), look = () => r.ask('GET', '/staff/people', undefined, me)
    expect((await look()).status).toBe(200)
    const set = (more: object) => r.ask('PUT', `/staff/people/${p.id}/access`, { ...access(['manager']), ...more }, boss)
    await set({ overrides: [{ permission: 'staff.manage', effect: 'DENY' }] })
    expect((await look()).code).toBe('FORBIDDEN')
    await set({})
    expect((await look()).status).toBe(200)
    expect((await r.ask('PATCH', `/staff/people/${p.id}`, input(p, { status: 'SUSPENDED' }), boss)).status).toBe(200)
    expect((await look()).code).toBe('SESSION_EXPIRED')
    expect((await login(p.email)).code).toBe('INVALID_CREDENTIALS')
  })
})

describe('a shared tablet', () => {
  const pair = async (branchId: string, screen = 'CASHIER') => (await r.ask<{ device: { id: string }; pairingCode: string }>('POST', '/staff/devices', { name: 'Till', screen, branchId }, await r.cookie(owner.id))).json
  const pin = (token: string, userId: string, code: string) => r.ask<{ csrfToken: string }>('POST', '/staff/auth/pin', { userId, pin: code }, { 'x-device-token': token })
  const withPin = async (key: string, branchId: string | null) => { const p = await r.staff(key, branchId); expect((await r.ask('PUT', '/staff/me/pin', { pin: '482913' }, await r.cookie(p.id))).status).toBe(204); return p }
  it('opens with a PIN, only in its branch, and never for money pages', async () => {
    const t = await pair(r.A), m = await withPin('manager', null), other = await withPin('cashier', r.B)
    expect((await r.ask<{ items: { id: string }[] }>('GET', '/staff/auth/people', undefined, { 'x-device-token': t.pairingCode })).json.items.map((x) => x.id)).toEqual([m.id])
    const open = await pin(t.pairingCode, m.id, '482913'), me = cookieOf(open)
    expect((await r.ask('GET', '/staff/me', undefined, me)).json).toMatchObject({ homeScreen: 'CASHIER', branchIds: [r.A] })
    expect((await pin(t.pairingCode, other.id, '482913')).code).toBe('INVALID_CREDENTIALS')
    expect((await r.ask('POST', '/staff/people', input({ email: 'thief@example.com' }), me)).details).toEqual({ reason: 'SIGN_IN_AGAIN' })
    expect((await r.ask('PUT', '/staff/me/pin', { pin: '739105' }, me)).details).toEqual({ reason: 'SIGN_IN_AGAIN' })
    expect((await r.ask('GET', `/staff/people?branchId=${r.B}`, undefined, me)).code).toBe('NOT_FOUND')
    // Taking the tablet away signs everybody on it out.
    expect((await r.ask('DELETE', `/staff/devices/${t.device.id}`, undefined, await r.cookie(owner.id))).status).toBe(204)
    expect((await r.ask('GET', '/staff/me', undefined, me)).code).toBe('SESSION_EXPIRED')
    expect((await pin(t.pairingCode, m.id, '482913')).code).toBe('UNAUTHENTICATED')
  })
  it('five wrong PINs lock it on every tablet for 15 minutes', async () => {
    const [one, two] = [await pair(r.A), await pair(r.A)], p = await withPin('cashier', r.A)
    const wrong = await Promise.all(Array.from({ length: 12 }, () => pin(one.pairingCode, p.id, '111112')))
    expect(wrong.filter((x) => x.code === 'INVALID_CREDENTIALS').length).toBe(5)
    expect((await pin(two.pairingCode, p.id, '482913')).code).toBe('ACCOUNT_LOCKED')
    await r.prisma.staffProfile.update({ where: { userId: p.id }, data: { pinLockedUntil: new Date(Date.now() - 1_000) } })
    expect((await pin(two.pairingCode, p.id, '482913')).status).toBe(200)
  })
  it('refuses an obvious PIN and a made-up tablet', async () => {
    const p = await r.staff('waiter', r.A), me = await r.cookie(p.id)
    for (const code of ['000000', '123456', '654321']) expect((await r.ask('PUT', '/staff/me/pin', { pin: code }, me)).status).toBe(422)
    expect((await pin('made-up', p.id, '482913')).code).toBe('UNAUTHENTICATED')
  })
  it('a shift starts and ends once', async () => {
    const p = await r.staff('waiter', r.A), me = await r.cookie(p.id), boss = await r.cookie(owner.id), tap = (x: string) => r.ask<{ id: string; endedAt: string | null }>('POST', `/staff/shifts/${x}`, undefined, me)
    const ins = await Promise.all([tap('clock-in'), tap('clock-in')])
    expect(ins[0]?.json.id).toBe(ins[1]?.json.id)
    const people = async () => (await r.ask<{ items: { id: string; onShift: boolean; isOwner: boolean }[] }>('GET', '/staff/people?limit=100', undefined, boss)).json.items, seen = async () => (await people()).find((x) => x.id === p.id)?.onShift
    expect([await seen(), (await people()).filter((x) => x.isOwner).map((x) => x.id)]).toEqual([true, [owner.id]])
    const mine = async () => (await r.ask<{ onShift: boolean }>('GET', '/staff/me', undefined, me)).json.onShift, before = await mine()
    const out = await tap('clock-out')
    expect([before, await mine()]).toEqual([true, false])
    expect((await tap('clock-out')).json).toEqual(out.json)
    expect(await seen()).toBe(false)
  })
})

describe('the one owner', () => {
  it('cannot be changed by anybody else, not even with every permission', async () => {
    const all = (await r.prisma.permission.findMany()).map((p) => p.key), p = await r.staff('manager'), before = await r.prisma.user.findUnique({ where: { id: owner.id }, include: { roles: true, staffProfile: true } })
    await r.ask('PUT', `/staff/people/${p.id}/access`, { ...access(['manager']), overrides: all.map((permission) => ({ permission, effect: 'ALLOW' })) }, await r.cookie(owner.id))
    const me = await r.cookie(p.id)
    expect((await r.ask<{ permissions: string[] }>('GET', '/staff/me', undefined, me)).json.permissions.sort()).toEqual(all.sort())
    for (const more of [{}, { status: 'SUSPENDED' }, { email: 'thief@example.com' }, { resetPin: true }, { resetMfa: true }, { fullName: 'Thief' }]) expect([more, (await r.ask('PATCH', `/staff/people/${owner.id}`, input(owner, more), me)).code]).toEqual([more, 'FORBIDDEN'])
    expect((await r.ask('PUT', `/staff/people/${owner.id}/access`, access(['waiter']), me)).code).toBe('FORBIDDEN')
    // Nor can they make themselves the second one, or make the role smaller.
    expect((await r.ask('PUT', `/staff/people/${p.id}/access`, access(['owner']), me)).code).toBe('PRIVILEGE_ESCALATION')
    expect((await r.ask('PATCH', `/staff/roles/${r.role('owner')}`, { name: 'Boss', homeScreen: 'ADMIN', permissions: [] }, me)).code).toBe('FORBIDDEN')
    expect(await r.prisma.user.findUnique({ where: { id: owner.id }, include: { roles: true, staffProfile: true } })).toEqual(before)
  })
  it('cannot lose the access by accident', async () => {
    const me = await r.cookie(owner.id)
    expect((await r.ask('PATCH', `/staff/people/${owner.id}`, input(owner, { status: 'SUSPENDED' }), me)).code).toBe('LAST_OWNER')
    expect((await r.ask('PUT', `/staff/people/${owner.id}/access`, access(['manager']), me)).code).toBe('LAST_OWNER')
    expect((await r.ask('PATCH', `/staff/roles/${r.role('owner')}`, { name: 'Owner', homeScreen: 'ADMIN', permissions: ['orders.read'] }, me)).code).toBe('LAST_OWNER')
    expect((await r.ask('DELETE', `/staff/roles/${r.role('owner')}`, undefined, me)).code).toBe('LAST_OWNER')
    expect((await r.ask('PATCH', `/staff/people/${owner.id}`, input(owner, { fullName: 'New Name' }), me)).status).toBe(200)
    // A personal "no" that somebody wrote into the database changes nothing.
    const some = await r.prisma.permission.findFirstOrThrow({ where: { key: 'roles.manage' } })
    await r.prisma.userPermissionOverride.create({ data: { userId: owner.id, permissionId: some.id, effect: 'DENY' } })
    expect((await r.ask('GET', '/staff/roles', undefined, me)).status).toBe(200)
  })
  it('is made once by the command, and gets a second link only without a password', async () => {
    const where = { keys: r.keys, dashboardOrigin: 'http://localhost:3000' }
    await expect(createOwner(r.db, where, 'second@example.com', 'Second')).rejects.toThrow('There is an owner already')
    await expect(createOwner(r.db, where, owner.email, 'Again')).rejects.toThrow('There is an owner already')
    await expect(createOwner(r.db, where, 'x', '')).rejects.toThrow('Use:')
    // Exactly as a person types it.
    const typed = (...words: string[]) => { const p = spawnSync(process.execPath, ['src/owner.ts', ...words], { cwd: path.resolve(import.meta.dirname, '../..'), env: { ...process.env, NODE_ENV: 'development', DATABASE_URL: r.url }, encoding: 'utf8' }); return [p.status, p.stdout + p.stderr] as const }
    expect(typed('second@example.com', 'Second')).toEqual([1, 'There is an owner already\n'])
    await r.prisma.user.update({ where: { id: owner.id }, data: { passwordHash: null } })
    expect(typed(owner.email, 'Again')[1]).toContain('http://localhost:3000/welcome#')
    const ticket = (await createOwner(r.db, where, owner.email, 'Again')).split('#')[1]
    expect((await r.ask('POST', '/auth/password-reset', { ticket, newPassword: 'olives and mushrooms' })).status).toBe(204)
    await r.prisma.user.update({ where: { id: owner.id }, data: { passwordHash: await hashPassword(PASSWORD) } })
  })
})

describe('giving access', () => {
  it('a manager cannot give roles.manage, nor reach roles at all', async () => {
    const m = await r.cookie((await r.staff('manager')).id), p = await r.staff('waiter')
    expect((await r.ask('PUT', `/staff/people/${p.id}/access`, { ...access(['waiter']), overrides: [{ permission: 'roles.manage', effect: 'ALLOW' }] }, m)).code).toBe('FORBIDDEN')
    expect((await r.ask('POST', '/staff/roles', { name: 'X', homeScreen: 'ADMIN', permissions: ['roles.manage'] }, m)).code).toBe('FORBIDDEN')
  })
  it('somebody who may give roles still gives only what they have', async () => {
    const boss = await r.cookie(owner.id), hr = await r.staff('waiter'), p = await r.staff('waiter')
    await r.ask('PUT', `/staff/people/${hr.id}/access`, { ...access(['waiter']), overrides: ['roles.manage', 'staff.manage'].map((permission) => ({ permission, effect: 'ALLOW' })) }, boss)
    const me = await r.cookie(hr.id), give = (id: string, body: object) => r.ask('PUT', `/staff/people/${id}/access`, body, me)
    for (const id of [p.id, hr.id]) {
      expect((await give(id, access(['manager']))).code).toBe('PRIVILEGE_ESCALATION')
      expect((await give(id, { ...access(['waiter']), overrides: [{ permission: 'settings.manage', effect: 'ALLOW' }] })).code).toBe('PRIVILEGE_ESCALATION')
    }
    expect((await r.ask('PATCH', `/staff/roles/${r.role('waiter')}`, { name: 'Waiter', homeScreen: 'WAITER', permissions: ['settings.manage'] }, me)).code).toBe('PRIVILEGE_ESCALATION')
    // Taking over the account of somebody with more is refused as well.
    const m = await r.staff('manager')
    for (const more of [{ email: 'mine@example.com' }, { resetMfa: true }]) expect((await r.ask('PATCH', `/staff/people/${m.id}`, input(m, more), me)).code).toBe('PRIVILEGE_ESCALATION')
    expect((await give(p.id, access(['waiter', r.A]))).status).toBe(200)
  })
  it('a manager of one branch neither sees nor changes people of another', async () => {
    const m = await r.staff('manager', r.A), me = await r.cookie(m.id), here = await r.staff('waiter', r.A), there = await r.staff('waiter', r.B), both = await r.staff('waiter', r.A)
    await r.prisma.userRole.create({ data: { id: newId(), userId: both.id, roleId: r.role('waiter'), branchId: r.B } })
    const list = await r.ask<{ items: { id: string }[] }>('GET', '/staff/people?limit=100', undefined, me), ids = list.json.items.map((x) => x.id)
    expect([ids.includes(here.id), ids.includes(there.id), ids.includes(owner.id)]).toEqual([true, false, false])
    expect((await r.ask('PATCH', `/staff/people/${here.id}`, input(here), me)).status).toBe(200)
    for (const x of [there, both, owner]) expect((await r.ask('PATCH', `/staff/people/${x.id}`, input(x, { status: 'SUSPENDED' }), me)).code).toBe('NOT_FOUND')
    expect((await r.ask('PATCH', `/staff/people/${here.id}`, input(here, { branchId: r.B }), me)).code).toBe('NOT_FOUND')
    expect((await r.ask('POST', '/staff/people', input({ email: 'far@example.com' }, { branchId: r.B }), me)).code).toBe('NOT_FOUND')
    expect((await r.ask('POST', '/staff/devices', { name: 'X', screen: 'KITCHEN', branchId: r.B }, me)).code).toBe('NOT_FOUND')
  })
  it('a new address needs a new password, and the old sessions end', async () => {
    const p = await r.staff('waiter', r.A), me = await r.cookie(p.id)
    expect((await r.ask('PATCH', `/staff/people/${p.id}`, input({ email: 'moved@example.com' }), await r.cookie(owner.id))).status).toBe(200)
    expect((await r.ask('GET', '/staff/me', undefined, me)).code).toBe('SESSION_EXPIRED')
    expect((await login('moved@example.com')).code).toBe('INVALID_CREDENTIALS')
    expect((await linkTo('moved@example.com')).length).toBeGreaterThan(40)
  })
  it('roles are made, changed and only removed when nobody has them', async () => {
    const boss = await r.cookie(owner.id), role = (await r.ask<{ id: string; permissions: string[] }>('POST', '/staff/roles', { name: 'Weekend cashier', homeScreen: 'CASHIER', permissions: ['payments.take', 'orders.read'] }, boss)).json, p = await r.staff()
    expect((await r.ask('POST', '/staff/roles', { name: 'X', homeScreen: 'ADMIN', permissions: ['orders.everything'] }, boss)).status).toBe(422)
    expect((await r.ask('PUT', `/staff/people/${p.id}/access`, { roles: [{ roleId: role.id }], overrides: [] }, boss)).status).toBe(200)
    const me = await r.cookie(p.id)
    expect((await r.ask('GET', '/staff/me', undefined, me)).json).toMatchObject({ homeScreen: 'CASHIER' })
    expect((await r.ask('DELETE', `/staff/roles/${role.id}`, undefined, boss)).code).toBe('ROLE_IN_USE')
    expect((await r.ask('PATCH', `/staff/roles/${role.id}`, { name: 'Weekend', homeScreen: 'CASHIER', permissions: ['staff.manage'] }, boss)).status).toBe(200)
    expect((await r.ask('GET', '/staff/people', undefined, me)).status).toBe(200)
    await r.ask('PUT', `/staff/people/${p.id}/access`, { roles: [], overrides: [] }, boss)
    expect((await r.ask('DELETE', `/staff/roles/${role.id}`, undefined, boss)).status).toBe(204)
    expect((await r.ask<{ items: unknown[] }>('GET', '/staff/permissions', undefined, boss)).json.items.length).toBe(37)
  })
  it('the log says who changed what, without names and addresses', async () => {
    const rows = await r.prisma.auditLog.findMany({ where: { action: { in: ['staff.changed', 'staff.access_changed', 'role.changed', 'staff.invited'] } } })
    expect(new Set(rows.map((x) => x.action)).size).toBe(4)
    expect(rows.every((x) => x.actorUserId && x.actorType === 'STAFF' && x.requestId)).toBe(true)
    expect(JSON.stringify(rows.map((x) => x.changes))).not.toMatch(/@example|Test Person/)
  })
})

describe('the example on the computer of a developer', () => {
  it('gives everybody without a password a way in, and the owner only a link', async () => {
    const { codeNow, giveAccounts, isLocal, newAccounts } = await import('../../prisma/local-staff.ts'), had = await r.staff('cashier'), fresh = await r.staff('waiter', r.A)
    await r.prisma.user.update({ where: { id: fresh.id }, data: { passwordHash: null, mfaSecretEnc: null } })
    await r.prisma.user.update({ where: { id: owner.id }, data: { passwordHash: null } })
    const { accounts, ownerLink } = await giveAccounts(r.db, r.keys, 'http://localhost:3000', newAccounts()), emails = accounts.people.map((p) => p.email)
    expect([emails.includes(fresh.email), emails.includes(had.email), emails.includes(owner.email), ownerLink?.startsWith('http://localhost:3000/welcome#')]).toEqual([true, false, false, true])
    expect((await login(had.email)).status).toBe(200)
    const one = await login(fresh.email, accounts.password)
    expect(one.json.enrolmentRequired).toBe(false)
    expect((await mfa(one.json.challengeId, codeNow(accounts))).status).toBe(200)
    // Again: nobody new, nobody twice, the same password.
    expect((await giveAccounts(r.db, r.keys, 'http://localhost:3000', accounts)).accounts.people.length).toBe(emails.length)
    expect(['postgresql://a:b@127.0.0.1:5433/x', 'postgresql://a:b@db.example.com/x', 'postgresql://a:b@localhost.example.com/x'].map(isLocal)).toEqual([true, false, false])
  })
})
