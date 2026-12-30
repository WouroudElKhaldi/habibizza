import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Controller } from '@nestjs/common'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import seedRoles from '../../../../docs/07-database/seed-roles.json' with { type: 'json' }
import { permissions } from '../../prisma/seed-base.ts'
import { operation, operations } from '../../src/contract.ts'
import { route } from '../../src/http.ts'
import { strictOf } from '../../src/limits.ts'
import { alsoWith } from '../../src/modules/access/access.rules.ts'
import { People } from '../../src/modules/access/people.ts'
import { Auth } from '../../src/modules/auth/auth.ts'
import { makeAccess } from '../../src/modules/auth/secrets.ts'
import { StaffAuth } from '../../src/modules/auth/staff.ts'
import { Users } from '../../src/modules/users/users.ts'
import { restaurant } from './people.ts'

// AC-14. The door is tested for every staff operation of the contract. Those that later phases build stand here as an empty route.
const built = new Set(['GET /health/live', 'GET /health/ready', 'POST /staff/media'])
const find = (c: { prototype: object }) => Object.getOwnPropertyNames(c.prototype).flatMap((m) => { const f: unknown = Object.getOwnPropertyDescriptor(c.prototype, m)?.value, op = typeof f === 'function' ? Reflect.getMetadata('hbz:operation', f) as { name: string } | undefined : undefined; return op ? [{ name: op.name, strict: strictOf({ getHandler: () => f } as never) }] : [] })
let r: Awaited<ReturnType<typeof restaurant>>
/** One question is open to everybody on purpose: whether somebody is signed in. It is tested with the sign-in. */
const staffRoutes = operations().filter((n) => operation(n).by.includes('staffCookie') && n !== 'GET /staff/auth/session')
beforeAll(async () => {
  const mine = [Auth, StaffAuth, People, Users].flatMap(find)
  for (const { name } of mine) built.add(name)
  class Empty {}
  for (const [i, name] of staffRoutes.filter((n) => !built.has(n)).entries()) {
    Object.defineProperty(Empty.prototype, `m${i}`, { value: (_: unknown, __: unknown, res?: { end: () => void }) => { res?.end() }, configurable: true, writable: true })
    route(Empty as unknown as { prototype: Record<string, unknown> }, `m${i}`, name)
  }
  Controller()(Empty)
  r = await restaurant('base_matrix', { controllers: [Empty] })
}, 60_000)
afterAll(() => r.app.close())

/** Only the door is looked at: with an empty body and an unknown id nothing is changed behind it. */
const knock = async (name: string, headers: Record<string, string>) => {
  const [method = '', address = ''] = name.split(' ')
  const res = await fetch(r.base + address.replace(/\{\w+\}/g, '00000000-0000-7000-8000-000000000000'), { method, headers: { ...headers, ...(method === 'GET' ? {} : { 'content-type': 'application/json' }) }, ...(method === 'GET' ? {} : { body: '{"unknown":1}' }) }).catch((e: Error) => { throw new Error(`${name} got no answer: ${String(e.cause)}`) })
  return res.status
}
const all = async (names: string[], headers: Record<string, string>) => Object.fromEntries(await Promise.all(names.map(async (n) => [n, await knock(n, headers)] as const)))
/** An empty route gives no proper answer, so whatever else comes back was behind the door. */
const doors = async (names: string[], headers: Record<string, string>) => Object.fromEntries(Object.entries(await all(names, headers)).map(([n, status]) => [n, [401, 403, 429].includes(status) ? status : 'in']))

const matrix = readFileSync(path.resolve(import.meta.dirname, '../../../../docs/04-architecture/authorization-matrix.md'), 'utf8')
/** Routes that a second permission opens too, as the matrix says. */
const also = new Map([...matrix.matchAll(/`([A-Z]+ [^`]+)` \(also with `([\w.]+)`\)/g)].map(([, name = '', permission = '']) => [name, permission]))

describe('who may open which door', () => {
  it('the matrix names routes that exist, and the server knows the same second permissions', () => {
    expect([...also.keys()].filter((n) => !staffRoutes.includes(n))).toEqual([])
    expect(Object.fromEntries(also)).toEqual(alsoWith)
  })
  it('knows every permission of the contract, and nothing else is in the database', () => {
    const inContract = new Set(staffRoutes.flatMap((n) => operation(n).permission ?? []))
    expect([...inContract].sort()).toEqual(permissions.map(([k]) => k).sort())
    expect(staffRoutes.length).toBeGreaterThan(90)
  })
  it('T-13: a door without a lock stands here by name, so that nobody opens one by forgetting its permission', () => {
    const free = (one: (o: ReturnType<typeof operation>) => boolean) => operations().filter((n) => one(operation(n))).toSorted()
    // What any member of the staff may do, because it is about themselves.
    expect(free((o) => o.by.includes('staffCookie') && !o.permission)).toEqual(['GET /staff/auth/session', 'GET /staff/branches', 'GET /staff/me', 'POST /staff/auth/logout', 'PUT /staff/me/pin'])
    // What anybody may ask without signing in.
    expect(free((o) => o.isPublic)).toEqual([
      'GET /branches', 'GET /branches/{id}/plan', 'GET /branches/{id}/slots', 'GET /categories', 'GET /health/live', 'GET /health/ready', 'GET /home', 'GET /menu', 'GET /payments/callback/{provider}', 'GET /products', 'GET /products/{slug}', 'GET /products/{slug}/reviews',
      'GET /restaurant', 'GET /staff/auth/session', 'GET /tables/{qrToken}', 'GET /theme', 'POST /auth/login', 'POST /auth/password-reset', 'POST /auth/refresh', 'POST /auth/register', 'POST /auth/verification-codes', 'POST /auth/verification-codes/confirm',
      'POST /branches/{id}/tables/{tableId}/join', 'POST /carts', 'POST /delivery/quote', 'POST /menu/price', 'POST /payments/webhook/{provider}', 'POST /staff/auth/login', 'POST /staff/auth/mfa', 'POST /tables/{qrToken}/join',
    ])
    // Neither public nor with a way to sign in: closed for everybody, a mistake in the contract.
    expect(free((o) => !o.isPublic && !o.by.length)).toEqual([])
  })
  it('nobody and customers open no staff door', async () => {
    const guest = await r.customer(), id = '00000000-0000-7000-8000-000000000001'
    await r.prisma.session.create({ data: { id, userId: guest.id, refreshTokenHash: 'a'.repeat(64), expiresAt: new Date(Date.now() + 9e6) } })
    for (const headers of [{} as Record<string, string>, { authorization: `Bearer ${makeAccess(r.keys, guest.id, id)}` }]) expect(new Set(Object.values(await all(staffRoutes, headers)))).toEqual(new Set([401]))
    await r.calm()
  })
  it.each(seedRoles.roles.map((x) => [x.key, x] as const))('%s: exactly the matrix', async (key, x) => {
    const headers = await r.cookie((await r.staff(key)).id), keys: readonly string[] = key === 'owner' ? permissions.map(([k]) => k) : x.permissions
    // Signing out comes last, or the others would be signed out too.
    const names = staffRoutes.filter((n) => n !== 'POST /staff/auth/logout'), expected = Object.fromEntries(names.map((n) => { const p = operation(n).permission; return [n, !p || keys.includes(p) || keys.includes(also.get(n) ?? '') ? 'in' : 403] }))
    expect(await doors(names, headers)).toEqual(expected)
    await r.calm()
  }, 30_000)
  it('the printed matrix says the same as the roles that are installed', () => {
    const text = matrix, rows = [...text.matchAll(/^\| `([\w.]+)` \|(.*)\|$/gm)]
    const names = [...(/^\| Permission \|(.*)\|$/m.exec(text)?.[1] ?? '').split('|')].map((n) => n.trim())
    expect(rows.length).toBe(permissions.length)
    for (const [, permission = '', cells = ''] of rows) for (const [i, cell] of cells.split('|').entries()) {
      const role = seedRoles.roles.find((x) => x.name === names[i])
      expect([permission, names[i], role?.key === 'owner' || role?.permissions.includes(permission)]).toEqual([permission, names[i], cell.includes('●')])
    }
  })
  it('a staff cookie opens no customer door', async () => {
    const names = operations().filter((n) => { const { by } = operation(n); return built.has(n) && by.includes('customerToken') })
    expect(names.length).toBeGreaterThan(5)
    expect(new Set(Object.values(await all(names, await r.cookie((await r.staff('manager')).id))))).toEqual(new Set([401]))
  })
  it('every route that the list calls strict is strict', () => {
    const list = readFileSync(path.resolve(import.meta.dirname, '../../../../docs/06-api-specification/endpoint-inventory.md'), 'utf8')
    for (const { name, strict } of [Auth, StaffAuth, People, Users].flatMap(find)) expect([name, strict !== undefined]).toEqual([name, list.split('\n').find((l) => l.startsWith(`| \`${name}\``))?.includes('strict rate limit')])
  })
})
