import { readFileSync } from 'node:fs'
import { Controller } from '@nestjs/common'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { operation, operations } from '../../src/contract.ts'
import { DomainError, errors } from '../../src/errors.ts'
import { route, type Input } from '../../src/http.ts'
import { freshDatabase } from './database.ts'
import { start } from './start.ts'

const pending = { status: 'VERIFICATION_SENT' }
// Pretend modules on real addresses of the contract.
let seen: Input | undefined
class Trial {
  register(input: Input) { seen = input; return pending }
  restaurant() { throw Object.assign(new Error('phone +9613000001 already exists in table users'), { code: 'P2002' }) }
  branches() { return { wrong: true } }
  theme() { throw new DomainError('RATE_LIMITED', { retryAfter: 7 }) }
  me() { return {} }
}
Controller()(Trial)
route(Trial, 'register', 'POST /auth/register')
route(Trial, 'restaurant', 'GET /restaurant')
route(Trial, 'branches', 'GET /branches')
route(Trial, 'theme', 'GET /theme')
route(Trial, 'me', 'GET /me')

const guest = { fullName: 'Test Person', email: 'test@example.com', phone: '+9613000001', password: 'a-long-test-word', acceptedTerms: true }
let s: Awaited<ReturnType<typeof start>>
beforeAll(async () => { s = await start(await freshDatabase('base_http'), { controllers: [Trial] }) })
afterAll(() => s.app.close())

describe('the contract', () => {
  it('has every error code, with the same status as the document', () => {
    const doc = readFileSync(new URL('../../../../docs/06-api-specification/error-codes.md', import.meta.url), 'utf8')
    const rows = [...doc.matchAll(/^\| `([A-Z_]+)` \| (\d+) \|/gm)].map((m) => [m[1], Number(m[2])])
    expect(Object.entries(errors).map(([code, [status]]) => [code, status])).toEqual(rows)
    const yaml = readFileSync(new URL('../../../../docs/06-api-specification/openapi.yaml', import.meta.url), 'utf8').split('    Error:\n')[1]?.split('            message:')[0]
    expect([...(yaml ?? '').matchAll(/- ([A-Z_]+)/g)].map((m) => m[1]).sort()).toEqual(Object.keys(errors).sort())
  })
  it('can check the request and the answer of every operation', () => {
    const all = operations()
    expect(all.length).toBeGreaterThan(160)
    for (const name of all) { const op = operation(name); op.wrongIn('path', {}); op.wrongIn('query', {}); op.wrongIn('body', {}); op.wrongAnswer({}) }
  })
  it('knows no other address', () => expect(() => operation('GET /secret')).toThrow('Not in openapi.yaml'))
})

describe('a request', () => {
  it('is answered and carries its number', async () => {
    const r = await s.call('GET', '/health/live')
    expect([r.status, r.json]).toEqual([200, { status: 'ok' }])
    expect(r.headers.get('x-request-id')).toMatch(/^req_[0-9a-f]{16}$/)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(r.headers.get('x-powered-by')).toBeNull()
    expect((await s.call('GET', '/health/ready')).json).toEqual({ status: 'ok', checks: { database: 'ok' } })
  })
  it('gets the status of the contract and reaches the module checked', async () => {
    const r = await s.call('POST', '/auth/register', guest)
    expect(r.status).toBe(operation('POST /auth/register').status)
    expect(seen?.body).toEqual(guest)
  })
  it.each([
    ['a missing field', { ...guest, email: undefined }, 'email', 'required'], ['a wrong form', { ...guest, phone: '03000001' }, 'phone', 'pattern'],
    ['an unknown field', { ...guest, isOwner: true }, 'isOwner', 'additionalProperties'], ['a text as yes', { ...guest, acceptedTerms: 'true' }, 'acceptedTerms', 'const'],
  ])('is refused with %s, by name of the field only', async (_, body, field, rule) => {
    const r = await s.call('POST', '/auth/register', body)
    expect(r.status).toBe(422)
    expect(r.json.error).toMatchObject({ code: 'VALIDATION_FAILED', requestId: r.headers.get('x-request-id') })
    expect(r.json.error?.details?.fields).toContainEqual({ field, rule })
    expect(r.text).not.toContain('03000001')
  })
  it.each([['broken JSON', '{"a":', {}], ['too much', JSON.stringify({ fullName: 'x'.repeat(110_000) }), {}], ['another kind of content', '<a/>', { 'content-type': 'text/xml' }], ['no body', undefined, {}]])('is refused with %s', async (_, body, headers) => {
    const r = await s.call('POST', '/auth/register', body, headers as Record<string, string>)
    expect([r.status, r.json.error?.code]).toEqual([422, 'VALIDATION_FAILED'])
  })
  it('with an unknown question in the address is refused', async () => expect((await s.call('GET', '/restaurant?debug=1')).status).toBe(422))
  it('to an unknown address, or without signing in, is refused', async () => {
    expect((await s.call('GET', '/nothing-here')).json.error?.code).toBe('NOT_FOUND')
    expect((await s.call('GET', '/me')).json.error?.code).toBe('UNAUTHENTICATED')
  })
  it('tells how long to wait', async () => { const r = await s.call('GET', '/theme'); expect([r.status, r.headers.get('retry-after')]).toEqual([429, '7']) })
  it('never shows what broke inside', async () => {
    const r = await s.call('GET', '/restaurant')
    expect([r.status, r.json.error?.code, r.json.error?.message]).toEqual([500, 'INTERNAL_ERROR', 'Something broke'])
    expect(r.text).not.toMatch(/phone|users|P2002/)
  })
  it('does not get an answer that breaks the contract', async () => {
    s.lines.length = 0
    expect((await s.call('GET', '/branches')).status).toBe(500)
    expect(s.lines.find((l) => l.event === 'broke')?.error).toContain('The answer of GET /branches breaks the contract')
  })
  it('with the mark of the last answer gets an empty one, also with "no-cache"', async () => {
    const first = await s.call('GET', '/health/live'), again = await s.call('GET', '/health/live', undefined, { 'if-none-match': first.headers.get('etag') ?? '', 'cache-control': 'no-cache' })
    expect([again.status, again.text]).toEqual([304, ''])
    // Longer than the 60 and 120 seconds of the usual proxies.
    expect(first.headers.get('keep-alive')).toBe('timeout=125')
  })
  it('from another website may not read the answer', async () => {
    const from = async (origin: string) => { const { headers } = await s.call('GET', '/health/live', undefined, { origin }); return [headers.get('access-control-allow-origin'), headers.get('access-control-allow-credentials')] }
    expect(await from('http://localhost:3000')).toEqual(['http://localhost:3000', 'true'])
    expect(await from('http://localhost:3002')).toEqual(['http://localhost:3002', null])
    expect((await from('https://evil.example'))[0]).toBeNull()
  })
})

it('the log holds no phone number, token, body or address', async () => {
  s.lines.length = 0
  await s.call('POST', '/auth/register', guest, { authorization: 'Bearer secret-token', cookie: 'staff=secret-cookie' })
  await s.call('GET', '/restaurant?phone=%2B9613000001')
  await s.call('GET', '/restaurant', undefined, { authorization: 'Bearer secret-token' })
  await s.call('GET', '/find/+9613000001')
  await expect.poll(() => s.lines.filter((l) => l.event === 'request').length).toBe(4)
  const all = JSON.stringify(s.lines)
  expect(all).not.toMatch(/9613000001|secret|Test Person|example\.com|a-long-test-word|already exists/)
  expect(s.lines.find((l) => l.event === 'broke')).toMatchObject({ error: 'Error P2002' })
  expect(s.lines.filter((l) => l.event === 'request').map((l) => [l.method, l.route, l.status])).toEqual([['POST', '/v1/auth/register', 200], ['GET', '/v1/restaurant', 422], ['GET', '/v1/restaurant', 500], ['GET', 'unknown', 404]])
})
