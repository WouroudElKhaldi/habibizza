import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { newId } from '../../src/ids.ts'
import { restaurant } from './people.ts'

type Line = { id: string; actor: string; about: string | null; action: string; entityId: string | null; changes: Record<string, unknown> | null; createdAt: string; branchId: string | null }
type Page = { items: Line[]; nextCursor: string | null }
let r: Awaited<ReturnType<typeof restaurant>>, owner: { id: string }, boss: Record<string, string>, manager: Record<string, string>
const read = (query = '', by = boss) => r.ask<Page>('GET', `/staff/audit-logs${query}`, undefined, by)
beforeAll(async () => {
  r = await restaurant('history')
  owner = await r.staff('owner')
  boss = await r.cookie(owner.id)
  const m = await r.staff('manager', r.A)
  await r.prisma.userPermissionOverride.create({ data: { userId: m.id, permissionId: (await r.prisma.permission.findUniqueOrThrow({ where: { key: 'audit.read' } })).id, effect: 'ALLOW' } })
  manager = await r.cookie(m.id)
  for (const id of [r.A, r.B]) expect((await r.ask('PUT', `/staff/branches/${id}`, { isPaused: true }, boss)).status).toBe(200)
  expect((await r.ask('POST', '/staff/promotions', { name: 'Ten', type: 'PERCENTAGE', value: 1000, startsAt: new Date().toISOString() }, boss)).status).toBe(201)
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())

it('says who did what, newest first, with the name of the person', async () => {
  const { items } = (await read()).json, name = (await r.prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).fullName
  expect(items.slice(0, 3)).toMatchObject([{ action: 'promotion.added', actor: name, branchId: null }, { action: 'branch.changed', actor: name, branchId: r.B, entityId: r.B, changes: { isPaused: { from: false, to: true } } }, { action: 'branch.changed', branchId: r.A }])
})
it('somebody of one branch sees only that branch', async () => {
  const mine = (await read('', manager)).json.items
  expect(mine.length).toBeGreaterThan(0)
  expect(new Set(mine.map((x) => x.branchId))).toEqual(new Set([r.A]))
  expect([(await read(`?branchId=${r.B}`, manager)).status, (await read(`?branchId=${r.B}`)).json.items.every((x) => x.branchId === r.B)]).toEqual([404, true])
  const cook = await r.cookie((await r.staff('chef', r.A)).id)
  expect([(await read('', cook)).status, (await read('', {})).status]).toEqual([403, 401])
})
it('says what it is about, as it is called now, but never names a guest', async () => {
  const p = await r.staff('waiter', r.A), guest = await r.customer(), at = new Date('2026-01-07T10:00:00Z'), q = r.prisma, id = newId
  const table = await q.diningTable.create({ data: { id: id(), branchId: r.A, number: 'T9', seats: 2, qrToken: id() } }), session = await q.tableSession.create({ data: { id: id(), tableId: table.id, joinCode: '1234' } })
  const order = await q.order.create({ data: { id: id(), branchId: r.A, fulfilment: 'PICKUP', currency: 'USD', currencyExponent: 2, subtotalMinor: 1_000n, totalMinor: 1_000n, paymentMethod: 'CASH_ON_PICKUP', contactName: 'Lina Example', contactPhone: '+96100000001' } })
  const olives = await q.ingredient.create({ data: { id: id(), key: 'olives', name: 'Olives', kind: 'vegetable' } }), look = await q.theme.findFirstOrThrow()
  await q.user.update({ where: { id: p.id }, data: { fullName: 'New Name' } })
  const lines: [string, string | null, string | null][] = [['user', p.id, 'New Name'], ['user', guest.id, null], ['branch', r.A, 'Beirut'], ['table', table.id, 'T9'], ['table_session', session.id, 'T9'], ['order', order.id, `#${order.orderNumber}`], ['ingredient', olives.id, 'Olives'], ['theme', look.id, look.name], ['product', id(), null], ['setting', 'tables.payAt', null], ['home', null, null]]
  for (const [entityType, entityId] of lines) await q.auditLog.create({ data: { id: id(), actorType: 'SYSTEM', action: 'test.about', entityType, entityId, createdAt: at } })
  expect((await read('?from=2026-01-07T00:00:00Z&to=2026-01-08T00:00:00Z')).json.items.map((x) => [x.entityId, x.about]).reverse()).toEqual(lines.map(([, entityId, about]) => [entityId, about]))
})
it('page by page every line comes once, also while new ones are written', async () => {
  const all = (await read('?limit=100')).json.items.map((x) => x.id), seen: string[] = []
  let cursor = ''
  do {
    const page = (await read(`?limit=2${cursor && `&cursor=${cursor}`}`)).json
    seen.push(...page.items.map((x) => x.id))
    cursor = page.nextCursor ?? ''
    await r.prisma.auditLog.create({ data: { id: newId(), actorType: 'SYSTEM', action: 'test.new', entityType: 'test' } })
  } while (cursor)
  expect(seen).toEqual(all)
  expect((await read('?cursor=nonsense')).status).toBe(422)
})
it('no name for a guest, the system or a person who is gone, and a time from and to', async () => {
  const at = new Date('2026-01-05T10:00:00Z'), line = (actorType: 'CUSTOMER' | 'SYSTEM' | 'STAFF', actorUserId: string | null) => r.prisma.auditLog.create({ data: { id: newId(), actorType, actorUserId, action: 'test.old', entityType: 'test', createdAt: at } })
  const guest = await r.customer()
  await line('CUSTOMER', guest.id); await line('SYSTEM', null); await line('STAFF', newId())
  const day = (from: string, to: string) => read(`?from=${from}T00:00:00Z&to=${to}T00:00:00Z`)
  expect((await day('2026-01-05', '2026-01-06')).json.items.map((x) => x.actor)).toEqual(['Staff', 'System', 'Customer'])
  expect((await day('2026-01-06', '2026-01-07')).json.items).toEqual([])
})
