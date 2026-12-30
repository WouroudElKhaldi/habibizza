import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tokens } from '../../../../packages/tokens/src/index.ts'
import { newId } from '../../src/ids.ts'
import { dayIn } from '../../src/modules/branches/branches.rules.ts'
import { restaurant } from '../base/people.ts'
import { need } from '../rules/screens.ts'

type Section = { id: string; type: string; title?: string; isActive: boolean }
type Theme = { id: string; status: string; version: number; tokens: Record<string, string>; sections?: Section[]; publishedAt: string | null; publishedBy: string | null }
type Branch = { branch: { id: string; name: string; phone: string; isPaused: boolean; hours: object[] }; isActive: boolean }
type Table = { id: string; number: string; seats: number; qrUrl: string; state: string; area: string | null; sessionId: string | null }
type Spot = { id: string; kind: string; x: number; y: number; w: number; h: number; turn: number; tableId?: string }
type Plan = { version: number; floors: { id: string; name: string[]; w: number; h: number; spots: Spot[] }[] }

let r: Awaited<ReturnType<typeof restaurant>>, boss: Record<string, string>, manager: Record<string, string>
beforeAll(async () => {
  r = await restaurant('offices')
  boss = await r.cookie((await r.staff('owner')).id)
  manager = await r.cookie((await r.staff('manager', r.A)).id)
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())
const answer = async (method: string, path: string, body?: unknown, by = boss) => { const a = await r.ask(method, path, body, by); return [a.status, a.code] }
const fields = async (method: string, path: string, body: unknown, by = boss) => { const a = await r.ask(method, path, body, by); return [a.status, (a.details?.['fields'] as { rule: string }[] | undefined)?.[0]?.rule] }

describe('looks (AC-22)', () => {
  const theme = async () => (await r.ask<Theme>('GET', '/theme')).json, publish = (id: string, by = boss) => r.ask<Theme>('POST', `/staff/themes/${id}/publish`, undefined, { ...by, 'idempotency-key': randomUUID() }), draft = (tokens: object, by = boss) => r.ask<Theme>('POST', '/staff/themes', { name: 'Summer', tokens }, by)
  it('keeps a draft that cannot be read, but does not publish it, and says which colour', async () => {
    const before = (await theme()).id, d = await draft({ brand: tokens.color.surface }), a = await publish(d.json.id)
    expect([d.status, (await theme()).id, (await answer('PATCH', `/staff/themes/${d.json.id}`, { name: 'Pale', tokens: { brand: tokens.color.surface } }))[0]]).toEqual([200, before, 200])
    expect([a.status, a.code, a.details]).toEqual([422, 'CONTRAST_TOO_LOW', { text: 'brandInk', on: 'bg', ratio: expect.any(Number) as number, needed: 4.5, theme: 'light' }])
    expect([await fields('POST', '/staff/themes', { name: 'X', tokens: { brand: 'red' } }), await fields('POST', '/staff/themes', { name: 'X', tokens: { shadow: tokens.color.brand } }), await fields('POST', '/staff/themes', { name: 'X', tokens: { corners: 'square' } })]).toEqual(Array(3).fill([422, 'token']))
  })
  it('a published look is there at once, may be kept for a minute, and going back works', async () => {
    const before = await theme(), d = (await draft({ ...before.tokens, brand: tokens.color.brandDeep })).json
    expect([d.status, (await theme()).id]).toEqual(['DRAFT', before.id])
    const p = await publish(d.id), now = await r.ask<Theme>('GET', '/theme')
    expect([p.status, now.json.id, now.json.tokens['brand'], now.headers.get('cache-control')]).toEqual([200, d.id, tokens.color.brandDeep, 'public, max-age=60'])
    // What was public stays as it was.
    expect([await fields('PATCH', `/staff/themes/${d.id}`, { name: 'S', tokens: {} }), await fields('PATCH', `/staff/themes/${before.id}`, { name: 'S', tokens: {} })]).toEqual([[422, 'draft'], [422, 'draft']])
    expect([(await publish(before.id)).status, (await theme()).id, (await publish(before.id)).status, (await publish(randomUUID())).status]).toEqual([200, before.id, 200, 404])
    expect(await r.prisma.theme.count({ where: { status: 'PUBLISHED' } })).toBe(1)
  })
  it('a look brings its first page, and going back brings back the old one', async () => {
    const live = async () => (await r.ask<{ items: Section[] }>('GET', '/staff/home-sections', undefined, boss)).json.items, looks = async () => (await r.ask<{ items: Theme[] }>('GET', '/staff/themes', undefined, boss)).json.items
    const old = (await theme()).id, look = (sections?: object[], name = 'Summer') => r.ask<Theme>('POST', '/staff/themes', { name, tokens: {}, ...(sections ? { sections } : {}) }, boss), s = (type: string, more = {}) => ({ type, config: {}, isActive: true, ...more })
    expect((await r.ask('PUT', '/staff/home-sections', { items: [s('hero', { title: 'Old' }), s('best', { isActive: false })] }, boss)).status).toBe(200)
    const first = await live(), next = (await look([{ ...first[0], title: 'New' }, s('categories')])).json
    // Only a draft: guests still see the old page. A new section has its id already.
    expect([await live(), next.publishedAt, next.publishedBy, next.sections?.map((x) => [x.type, x.title, x.id.length])]).toEqual([first, null, null, [['hero', 'New', 36], ['categories', undefined, 36]]])
    const p = (await publish(next.id)).json
    expect((await r.ask<Theme>('GET', '/theme')).json).toMatchObject({ publishedAt: p.publishedAt, publishedBy: null })
    expect([await live(), p.publishedBy, typeof p.publishedAt]).toEqual([next.sections, (await r.prisma.user.findFirstOrThrow({ where: { roles: { some: { role: { key: 'owner' } } } } })).fullName, 'string'])
    // Changed while it was live, so that is the page this look brings from now on.
    expect((await r.ask('PUT', '/staff/home-sections', { items: next.sections?.slice(0, 1) }, boss)).status).toBe(200)
    const changed = await live()
    expect((await looks()).find((t) => t.id === next.id)?.sections).toEqual(changed)
    await publish(old)
    expect([await live(), (await looks()).find((t) => t.id === next.id)?.sections]).toEqual([first, changed])
    // Without its own page, a look leaves the page as it is.
    const colours = (await look()).json
    expect('sections' in colours).toBe(false)
    await publish(colours.id)
    expect(await live()).toEqual(first)
    expect((await Promise.all([look([s('best', { config: { productIds: [newId()] } })]), look([s('collection', { config: { category: 'nowhere' } })]), look([first[0] ?? {}, first[0] ?? {}])])).map((x) => x.status)).toEqual([422, 422, 422])
    await publish(old)
  })
  it('two people publish at the same moment: one after the other', async () => {
    const [a, b] = [(await draft({})).json.id, (await draft({ corners: 'soft' })).json.id]
    expect((await Promise.all([publish(a), publish(b)])).map((x) => x.status)).toEqual([200, 200])
    expect(await r.prisma.theme.count({ where: { status: 'PUBLISHED' } })).toBe(1)
  })
  it('the home page takes only sections that lead somewhere', async () => {
    const put = (items: object[]) => r.ask<{ sections: { id: string; type: string; isActive: boolean }[] }>('PUT', '/staff/home-sections', { items }, boss), s = (type: string, more = {}) => ({ type, config: {}, isActive: true, ...more })
    const first = await put([s('hero'), s('banner', { isActive: false, title: 'Hello', titleAr: 'مرحبا' })])
    expect([first.status, first.json.sections.map((x) => [x.type, x.isActive])]).toEqual([200, [['hero', true], ['banner', false]]])
    expect((await r.ask<{ sections: object[] }>('GET', '/home')).json.sections).toHaveLength(1)
    expect((await r.ask<{ items: object[] }>('GET', '/staff/home-sections', undefined, boss)).json.items).toMatchObject([{ type: 'hero', isActive: true }, { type: 'banner', isActive: false, title: 'Hello', titleAr: 'مرحبا' }])
    const kept = need(first.json.sections[1]).id
    expect((await put([s('banner', { id: kept })])).json.sections.map((x) => x.id)).toEqual([kept])
    expect((await Promise.all([put([s('best', { config: { productIds: [randomUUID()] } })]), put([s('collection', { config: { category: 'nowhere' } })]), put([s('hero', { id: randomUUID() })])])).map((x) => x.status)).toEqual([422, 422, 422])
  })
})

describe('settings', () => {
  it('change on top of the version that was seen, and only the known ones', async () => {
    const { items } = (await r.ask<{ items: { key: string; value: unknown; version: number }[] }>('GET', '/staff/settings', undefined, boss)).json, payAt = need(items.find((x) => x.key === 'tables.payAt'))
    const put = (key: string, value: unknown, version = payAt.version) => answer('PUT', `/staff/settings/${key}`, { value, version })
    expect([await put('tables.payAt', 'BEFORE'), await put('tables.payAt', 'END'), await put('tables.payAt', 'NEVER', 2), await put('secret', 1)]).toEqual([[200, undefined], [409, 'VERSION_CONFLICT'], [422, 'VALIDATION_FAILED'], [404, 'NOT_FOUND']])
    expect(await answer('GET', '/staff/settings', undefined, manager)).toEqual([403, 'FORBIDDEN'])
  })
  it('tax and service, in percent, are changed for all branches and written down', async () => {
    type Charges = { taxPercent: number; pricesIncludeTax: boolean; servicePercent: number }
    const put = (body: object, by = boss) => r.ask<Charges>('PUT', '/staff/charges', body, by), read = async () => (await r.ask<Charges>('GET', '/staff/charges', undefined, boss)).json, before = await read()
    const a = await put({ taxPercent: 11.25, pricesIncludeTax: false, servicePercent: 50 })
    expect([a.status, a.json, await read()]).toEqual([200, { taxPercent: 11.25, pricesIncludeTax: false, servicePercent: 50 }, a.json])
    expect((await r.ask('GET', '/restaurant')).json).toMatchObject({ taxPercent: 11.25, pricesIncludeTax: false })
    expect((await r.prisma.auditLog.findFirstOrThrow({ where: { action: 'charges.changed' } })).changes).toEqual({ from: before, to: a.json })
    expect(await Promise.all([{ taxPercent: 11.255 }, { taxPercent: 51 }, { servicePercent: -1 }].map(async (x) => (await put({ ...before, ...x })).status))).toEqual([422, 422, 422])
    expect([(await put(before, manager)).status, (await answer('GET', '/staff/charges', undefined, manager))[0], (await put(before)).json]).toEqual([403, 403, before])
  })
  it('the exchange rate counts from now on', async () => {
    await r.prisma.restaurant.updateMany({ data: { cashCurrency: 'LBP' } })
    const set = (rate: string, toCurrency = 'LBP') => answer('POST', '/staff/exchange-rates', { fromCurrency: 'USD', toCurrency, rate })
    expect([await set('89500'), await set('0'), await set('1', 'EUR'), await set('9999999999999')].map((x) => x[0])).toEqual([200, 422, 422, 422])
    expect((await r.ask<{ exchangeRate: object }>('GET', '/restaurant')).json.exchangeRate).toEqual({ fromCurrency: 'USD', toCurrency: 'LBP', rate: '89500' })
  })
})

describe('branches', () => {
  it('a new one is hidden, has a plan to begin with, and is shown when the owner says so', async () => {
    const add = await r.ask<Branch>('POST', '/staff/branches', { name: 'Byblos', nameAr: 'جبيل' }, boss), id = add.json.branch.id, guests = async () => (await r.ask<{ items: { name: string }[] }>('GET', '/branches')).json.items.map((b) => b.name)
    expect([add.status, add.json.isActive, await guests()]).toEqual([201, false, ['Beirut', 'Tripoli']])
    const plan = (await r.ask<Plan>('GET', `/staff/branches/${id}/plan`, undefined, boss)).json, tables = (await r.ask<{ items: Table[] }>('GET', `/staff/tables?branchId=${id}`, undefined, boss)).json.items
    expect([plan.version, plan.floors.length, tables.map((t) => [t.number, t.area, t.state])]).toEqual([1, 1, ['1', '2', '3', '4', '5', '6'].map((n) => [n, 'Ground floor', 'FREE'])])
    expect([await fields('POST', '/staff/branches', { name: 'BYBLOS', nameAr: 'x' }), await fields('PUT', `/staff/branches/${id}`, { nameAr: 'Beirut' })]).toEqual([[422, 'taken'], [422, 'taken']])
    expect(await answer('PUT', `/staff/branches/${id}`, { isActive: true, phone: '+96100000009', deliveryKm: 3.5 })).toEqual([200, undefined])
    expect(await guests()).toContain('Byblos')
    expect(await answer('PUT', `/staff/branches/${id}`, { isActive: false })).toEqual([200, undefined])
  })
  it('somebody of one branch sees and changes only that one', async () => {
    expect((await r.ask<{ items: Branch[] }>('GET', '/staff/branches', undefined, manager)).json.items.map((b) => b.branch.name)).toEqual(['Beirut'])
    expect(await answer('PUT', `/staff/branches/${r.B}`, { isPaused: true }, manager)).toEqual([404, 'NOT_FOUND'])
    expect(await answer('POST', '/staff/branches', { name: 'Mine', nameAr: 'لي' }, manager)).toEqual([403, 'FORBIDDEN'])
    const p = await r.ask<Branch>('PUT', `/staff/branches/${r.A}`, { isPaused: true }, manager)
    expect([p.status, p.json.branch.isPaused]).toEqual([200, true])
    await r.ask('PUT', `/staff/branches/${r.A}`, { isPaused: false }, manager)
  })
  it('the last open one stays, also when two people hide the last two', async () => {
    const both = await Promise.all([r.A, r.B].map((id) => fields('PUT', `/staff/branches/${id}`, { isActive: false })))
    expect(both.map((x) => x[0]).sort()).toEqual([200, 422])
    expect(both).toContainEqual([422, 'lastBranch'])
    await r.prisma.branch.updateMany({ where: { id: { in: [r.A, r.B] } }, data: { isActive: true } })
  })
  it('phone and email can be left empty, the address not', async () => {
    const put = (body: object) => r.ask<{ branch: { phone: string; email: string | null } }>('PUT', `/staff/branches/${r.B}`, body, boss)
    expect((await put({ phone: '+96100000007', email: 'b@example.com' })).json.branch).toMatchObject({ phone: '+96100000007', email: 'b@example.com' })
    expect((await put({ isPaused: false })).json.branch).toMatchObject({ phone: '+96100000007', email: 'b@example.com' })
    expect((await put({ phone: null, email: null })).json.branch).toMatchObject({ phone: '', email: null })
    expect(await fields('PUT', `/staff/branches/${r.B}`, { addressLine: '' })).toEqual([422, 'required'])
  })
  it('special days are shown from today on, and saving them keeps last night', async () => {
    type Day = { date: string; isClosed: boolean }
    const day = (n: number) => dayIn('Asia/Beirut', new Date(Date.now() + n * 86_400_000)), read = async () => (await r.ask<{ items: { branch: { id: string }; exceptions: Day[] }[] }>('GET', '/staff/branches', undefined, boss)).json.items.find((b) => b.branch.id === r.B)?.exceptions
    const put = (exceptions: object[]) => answer('PUT', `/staff/branches/${r.B}/hours`, { weekly: [], exceptions })
    const last = { date: day(-1), isClosed: false, opensMin: 600, closesMin: 1560 }, days = [{ date: day(0), isClosed: true, reason: 'Repairs' }, { date: day(9), isClosed: false, opensMin: 600, closesMin: 900 }]
    expect([await put([...days, last]), await read()]).toEqual([[200, undefined], days])
    expect([await put(days.slice(1)), await read(), await r.prisma.businessHourException.count({ where: { branchId: r.B } })]).toEqual([[200, undefined], days.slice(1), 2])
    expect([await put([]), await read()]).toEqual([[200, undefined], []])
  })
  it('hours do not overlap, also not over midnight or from Saturday into Sunday', async () => {
    const put = (weekly: number[][], exceptions?: object[]) => fields('PUT', `/staff/branches/${r.A}/hours`, { weekly: weekly.map(([dayOfWeek, opensMin, closesMin]) => ({ dayOfWeek, opensMin, closesMin })), ...(exceptions ? { exceptions } : {}) }, manager)
    expect(await put([[1, 600, 840], [1, 840, 1500], [2, 60, 600]], [{ date: '2027-01-01', isClosed: true, reason: 'New Year' }, { date: '2027-01-02', isClosed: false, opensMin: 600, closesMin: 700 }])).toEqual([200, undefined])
    expect([await put([[1, 600, 900], [1, 840, 1500]]), await put([[1, 600, 1500], [2, 30, 90]]), await put([[6, 1200, 1600], [0, 100, 300]]), await put([[1, 600, 600]]), await put([[1, 0, 1441]])]).toEqual([[422, 'overlap'], [422, 'overlap'], [422, 'overlap'], [422, 'length'], [422, 'length']])
    expect([await put([], [{ date: '2027-01-01', isClosed: false }]), await put([], [{ date: '2027-01-01', isClosed: true }, { date: '2027-01-01', isClosed: true }])]).toEqual([[422, 'length'], [422, 'dateTwice']])
    expect(await r.prisma.businessHour.count({ where: { branchId: r.A } })).toBe(3)
    // Only the week changes: the special days stay.
    await put([[3, 600, 900]])
    expect(await r.prisma.businessHourException.count({ where: { branchId: r.A } })).toBe(2)
  })
})

describe('tables and the floor plan', () => {
  const plan = async () => (await r.ask<Plan>('GET', `/staff/branches/${r.A}/plan`, undefined, manager)).json, tables = async () => (await r.ask<{ items: Table[] }>('GET', '/staff/tables', undefined, manager)).json.items
  const spot = (tableId: string, x: number): Spot => ({ id: `s-${x}`, kind: 'TABLE', x, y: 0, w: 100, h: 100, turn: 0, tableId }), floor = (spots: Spot[]) => [{ id: 'f1', name: ['Hall', 'صالة'], w: 1000, h: 800, spots }]
  const save = (version: number, list: { id: string; number: string; seats: number }[], spots = list.map((t, i) => spot(t.id, i * 150))) => r.ask<Plan>('PUT', `/staff/branches/${r.A}/plan`, { version, floors: floor(spots), tables: list }, manager)
  const one = { id: randomUUID(), number: '1', seats: 2 }, two = { id: randomUUID(), number: '2', seats: 4 }
  it('starts at version 0, and is saved only on top of what was seen', async () => {
    expect(await plan()).toEqual({ version: 0, floors: [] })
    const first = await save(0, [one, two]), late = await save(0, [one])
    expect([first.status, first.json.version, late.status, late.code, late.details]).toEqual([200, 1, 409, 'VERSION_CONFLICT', { version: 1 }])
    expect((await tables()).map((t) => [t.number, t.area, t.state])).toEqual([['1', 'Hall', 'FREE'], ['2', 'Hall', 'FREE']])
  })
  it('two tables swap their numbers and keep their codes', async () => {
    const code = new Map((await tables()).map((t) => [t.id, t.qrUrl]))
    expect((await save(1, [{ ...one, number: '2' }, { ...two, number: '1' }])).status).toBe(200)
    expect((await tables()).map((t) => [t.id, t.number, t.qrUrl])).toEqual([[two.id, '1', code.get(two.id)], [one.id, '2', code.get(one.id)]])
    expect((await save(2, [one, two])).status).toBe(200)
  })
  it('refuses plans that cannot be', async () => {
    const foreign = await r.prisma.diningTable.create({ data: { id: randomUUID(), branchId: r.B, number: '1', seats: 2, qrToken: randomUUID() } })
    const rule = async (list: { id: string; number: string; seats: number }[], spots?: Spot[]) => { const a = await save(3, list, spots); return [a.status, (a.details?.['fields'] as { rule: string }[] | undefined)?.[0]?.rule] }
    expect([await rule([one, { ...two, number: ' 1 ' }]), await rule([one], [spot(two.id, 0)]), await rule([one], [spot(one.id, 0), spot(one.id, 200)]), await rule([one, { id: foreign.id, number: '9', seats: 2 }]), await rule([one], [{ ...spot(one.id, 0), w: 1 }])]).toEqual([[422, 'number'], [422, 'place'], [422, 'place'], [422, 'place'], [422, 'size']])
    expect((await plan()).version).toBe(3)
  })
  it('a table with guests stays; later it goes, its number is free, and coming back it has a new code', async () => {
    const session = await r.prisma.tableSession.create({ data: { id: randomUUID(), tableId: two.id, joinCode: '1234' } }), code = need((await tables()).find((t) => t.id === two.id)).qrUrl
    expect((await tables()).map((t) => [t.number, t.state, t.sessionId])).toEqual([['1', 'FREE', null], ['2', 'ORDERING', session.id]])
    const busy = await save(3, [one])
    expect([busy.status, busy.code, busy.details]).toEqual([409, 'TABLE_OCCUPIED', { table: '2' }])
    await r.prisma.tableSession.update({ where: { id: session.id }, data: { status: 'CLOSED', closedAt: new Date() } })
    const other = { id: randomUUID(), number: '2', seats: 6 }
    expect([(await save(3, [one, other])).status, (await tables()).map((t) => t.id)]).toEqual([200, [one.id, other.id]])
    expect((await save(4, [one, two])).status).toBe(200)
    expect(need((await tables()).find((t) => t.id === two.id)).qrUrl).not.toBe(code)
    expect(await r.prisma.tableSession.count({ where: { tableId: two.id } })).toBe(1)
  })
  it('one table alone: added, changed, a new code, and an open plan becomes old', async () => {
    const v = (await plan()).version, add = await r.ask<Table>('POST', '/staff/tables', { branchId: r.A, number: 'T7', seats: 8 }, manager), id = add.json.id
    expect([add.status, add.json.area, (await plan()).version]).toEqual([201, null, v + 1])
    expect((await save(v, [one, two])).code).toBe('VERSION_CONFLICT')
    expect([await fields('POST', '/staff/tables', { branchId: r.A, number: '1', seats: 2 }, manager), await fields('PATCH', `/staff/tables/${id}`, { branchId: r.B, number: 'T7', seats: 8 }), await fields('PATCH', `/staff/tables/${id}`, { branchId: r.A, number: '1', seats: 8 }, manager)]).toEqual([[422, 'taken'], [422, 'other'], [422, 'taken']])
    const fresh = await r.ask<Table>('POST', `/staff/tables/${id}/qr`, undefined, manager)
    expect([fresh.status, fresh.json.qrUrl === add.json.qrUrl, /\/t\/[\w-]{43}$/.test(fresh.json.qrUrl)]).toEqual([200, false, true])
    expect([await answer('POST', '/staff/tables', { branchId: r.B, number: '5', seats: 2 }, manager), await answer('GET', `/staff/branches/${r.B}/plan`, undefined, manager), await answer('POST', `/staff/tables/${id}/qr`, undefined, await r.cookie((await r.staff('waiter', r.A)).id))]).toEqual([[404, 'NOT_FOUND'], [404, 'NOT_FOUND'], [403, 'FORBIDDEN']])
    // The log never holds the code: whoever has it sits at the table.
    expect(JSON.stringify(await r.prisma.auditLog.findMany())).not.toContain(need(fresh.json.qrUrl.split('/t/')[1]))
  })
})
