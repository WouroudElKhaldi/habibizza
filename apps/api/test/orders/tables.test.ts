import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { connect } from '../../prisma/db.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { newId } from '../../src/ids.ts'
import { csrfOf } from '../../src/modules/auth/identity.ts'
import { KeyRing, newToken, sha256 } from '../../src/modules/auth/secrets.ts'
import { Books } from '../../src/modules/payments/books.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'
import { need } from '../rules/screens.ts'

type Headers = Record<string, string>
type Cart = { version: number; items: { id: string; guestId: string | null; guestName: string | null; quantity: number }[] }
type Share = { id: string; label: string; status: string; amountMinor: number; tipMinor: number; refundedMinor: number; method: string | null; guestId: string | null; items: { orderItemId: string; allocatedMinor: number }[] }
type Bill = { items: { orderItemId: string; guestId: string | null; guestName: string | null; lineTotalMinor: number; coveredMinor: number; paidMinor: number }[]; totals: { totalMinor: number; tipMinor: number }; paidMinor: number; reservedMinor: number; remainingMinor: number; shares: Share[] }
type Round = { id: string; status: string; roundNumber: number; tableNumber: string; items: { id: string; guestId: string | null; guestName: string | null }[]; totals: { totalMinor: number } }
type Party = { id: string; tableId: string; tableNumber: string; status: string; joinCode: string; approved: boolean; openedAt: string; closedAt: string | null; guests: { id: string; displayName: string; colorIndex: number; isMe: boolean; byStaff: boolean }[]; cart: Cart | null; rounds: Round[]; bill: Bill }
type Call = { id: string; sessionId: string; guestName: string | null; note: string | null; type: string; status: string; shareId: string | null; tableNumber: string }

let s: Awaited<ReturnType<typeof start>>, beirut = '', pizza = ''
const people: Record<string, Headers> = {}
beforeAll(async () => {
  const url = await freshDatabase('orders_tables'), db = connect(url)
  await seedDemo(db)
  await db.$disconnect()
  s = await start(url)
  const q = s.db.apart, { keys } = s.app.get(KeyRing)
  beirut = (await q.branch.findFirstOrThrow({ where: { name: 'Beirut' } })).id
  await q.businessHour.deleteMany({ where: { branchId: beirut } })
  await q.businessHour.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({ id: newId(), branchId: beirut, dayOfWeek, opensMin: 0, closesMin: 1_440 })) })
  await q.businessHourException.deleteMany()
  await q.branch.update({ where: { id: beirut }, data: { approveFirstRound: true } })
  pizza = need((await q.product.findUniqueOrThrow({ where: { slug: 'margherita' }, include: { variants: true } })).variants.find((v) => v.code === 'M')).id
  for (const key of ['manager', 'manager 2', 'cashier', 'waiter', 'chef']) {
    const userId = newId(), id = newId(), token = newToken(), { id: roleId } = await q.role.findUniqueOrThrow({ where: { key: key.replace(' 2', '') } })
    await q.user.create({ data: { id: userId, kind: 'STAFF', email: `${key.replace(' ', '')}@test.example`, fullName: `Test ${key}`, roles: { create: { id: newId(), roleId, branchId: beirut } }, staffProfile: { create: { jobTitle: key, branchId: beirut } } } })
    await q.session.create({ data: { id, userId, refreshTokenHash: sha256(token), expiresAt: new Date(Date.now() + 3_600_000) } })
    people[key] = { cookie: `__Host-staff=${token}`, 'x-csrf-token': csrfOf(keys, id) }
  }
  expect((await staff('cashier', 'POST', '/staff/cash-shifts', { branchId: beirut, openingFloat: { USD: '20000', LBP: '0' } })).status).toBeLessThan(300)
})
beforeEach(() => s.db.apart.rateLimit.deleteMany())
afterAll(() => s.app.close())

const ask = async <T>(method: string, path: string, body?: unknown, by: Headers = {}) => { const r = await s.call(method, path, body, { 'idempotency-key': randomUUID(), ...by }); return { status: r.status, code: r.json.error?.code, details: (r.json.error?.details ?? {}) as Record<string, unknown>, json: r.json as unknown as T } }
const staff = <T = Party>(key: string, method: string, path: string, body?: unknown) => ask<T>(method, path, body, people[key])
let last = 0
const table = async (more: object = {}) => s.db.apart.diningTable.create({ data: { id: newId(), branchId: beirut, number: `T${++last}`, seats: 4, qrToken: newToken(), ...more } })
type Phone = { by: Headers; id: string; go: <T = Party>(method: string, path: string, body?: unknown) => ReturnType<typeof ask<T>> }
async function join(qrToken: string, displayName: string, joinCode?: string) {
  const a = await ask<{ guestToken: string; session: Party }>('POST', `/tables/${qrToken}/join`, { displayName, ...(joinCode ? { joinCode } : {}) })
  expect(a.status, JSON.stringify(a.json)).toBe(200)
  const by = { 'x-table-token': a.json.guestToken }
  const phone: Phone = { by, id: need(a.json.session.guests.find((g) => g.isMe)).id, go: (method, path, body) => ask(method, `/table-session${path}`, body, by) }
  return { phone, party: a.json.session }
}
/** People at a new table. */
async function seated(...names: string[]) {
  const t = await table(), [first, ...others] = names, one = await join(t.qrToken, first ?? 'Nour'), phones = [one.phone]
  for (const n of others) phones.push((await join(t.qrToken, n, one.party.joinCode)).phone)
  return { t, id: one.party.id, code: one.party.joinCode, phones: phones as [Phone, ...Phone[]] }
}
const look = async (p: Phone) => (await p.go('GET', '')).json
async function puts(p: Phone, quantity = 1) { const a = await p.go<Cart>('POST', '/items', { variantId: pizza, quantity, choices: [], cartVersion: need((await look(p)).cart ?? undefined).version }); expect(a.status, JSON.stringify(a.json)).toBe(200); return a.json }
const sends = async (p: Phone) => { const a = await p.go<Round>('POST', '/rounds', { cartVersion: (await look(p)).cart?.version }); expect(a.status, JSON.stringify(a.json)).toBe(201); return a.json }
/** Everybody has ordered one pizza and it was approved. */
async function eating(...names: string[]) {
  const x = await seated(...names)
  for (const p of x.phones) await puts(p)
  await sends(x.phones[0])
  expect((await staff('waiter', 'POST', `/staff/table-sessions/${x.id}/approve`)).json.approved).toBe(true)
  return x
}
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
const cash = (billShareId: string, amountMinor: number, more: object = {}) => staff<{ payment: { status: string } }>('cashier', 'POST', '/staff/payments/cash', { billShareId, tendered: [{ currency: 'USD', amountMinor }], ...more })

describe('joining', () => {
  it('BR-40: the first opens the table, the next need the code, the same phone comes back', async () => {
    const t = await table(), before = await ask<{ isTaken: boolean; guestCount: number; tableNumber: string; isOpenNow: boolean }>('GET', `/tables/${t.qrToken}`)
    expect(before.json).toMatchObject({ tableNumber: t.number, isTaken: false, guestCount: 0, isOpenNow: true })
    const { phone, party } = await join(t.qrToken, ' Nour ')
    expect([party.guests, party.approved, party.status, party.joinCode.length, party.cart?.items]).toEqual([[{ id: phone.id, displayName: 'Nour', colorIndex: 0, isMe: true, byStaff: false }], false, 'OPEN', 4, []])
    const next = (body: object, by?: Headers) => ask<{ guestToken: string; session: Party }>('POST', `/tables/${t.qrToken}/join`, body, by)
    expect((await next({ displayName: 'Rita' })).code).toBe('JOIN_CODE_REQUIRED')
    expect((await next({ displayName: 'Rita', joinCode: party.joinCode === '0000' ? '1111' : '0000' })).code).toBe('JOIN_CODE_INVALID')
    expect((await next({ displayName: 'nour', joinCode: party.joinCode })).details).toEqual({ fields: [{ field: 'displayName', rule: 'taken' }] })
    expect((await next({ displayName: 'Rita', joinCode: party.joinCode })).json.session.guests.map((g) => [g.displayName, g.colorIndex, g.isMe])).toEqual([['Nour', 0, false], ['Rita', 1, true]])
    const again = await next({ displayName: 'Somebody' }, phone.by)
    expect([again.json.guestToken, again.json.session.id, again.json.session.guests.length]).toEqual([phone.by['x-table-token'], party.id, 2])
    expect((await ask<{ guestCount: number }>('GET', `/tables/${t.qrToken}`)).json.guestCount).toBe(2)
  })
  it('five people scan a free table at once: one party', async () => {
    const t = await table(), all = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((displayName) => ask('POST', `/tables/${t.qrToken}/join`, { displayName })))
    expect(all.map((x) => x.code ?? 'ok').toSorted()).toEqual([...Array(4).fill('JOIN_CODE_REQUIRED') as string[], 'ok'])
    expect(await s.db.apart.tableSession.count({ where: { tableId: t.id } })).toBe(1)
  })
  it('after ten wrong codes the right one does not help either', async () => {
    const { t, code } = await seated('Nour'), wrong = code === '0000' ? '1111' : '0000', go = (joinCode: string) => ask('POST', `/tables/${t.qrToken}/join`, { displayName: randomUUID().slice(0, 8), joinCode })
    expect((await go(code)).status).toBe(200)
    expect(new Set((await Promise.all(Array.from({ length: 10 }, () => go(wrong)))).map((x) => x.code))).toEqual(new Set(['JOIN_CODE_INVALID']))
    expect((await go(code)).code).toBe('RATE_LIMITED')
  })
  it('T-22: a replaced code, a closed branch and a token from yesterday lead nowhere', async () => {
    const { t, id, phones: [p] } = await seated('Nour'), q = s.db.apart
    await q.branch.update({ where: { id: beirut }, data: { isPaused: true } })
    const free = await table(), closed = await ask('POST', `/tables/${free.qrToken}/join`, { displayName: 'x' })
    await puts(p)
    const late = await p.go('POST', '/rounds', { cartVersion: (await look(p)).cart?.version })
    await q.branch.update({ where: { id: beirut }, data: { isPaused: false } })
    expect([closed.code, late.code]).toEqual(['BRANCH_CLOSED', 'BRANCH_CLOSED'])
    await staff('manager', 'POST', `/staff/tables/${t.id}/qr`)
    expect((await ask('GET', `/tables/${t.qrToken}`)).code).toBe('TABLE_INACTIVE')
    expect((await look(p)).id).toBe(id)
    expect((await staff('waiter', 'POST', `/staff/table-sessions/${id}/close`)).json.status).toBe('CLOSED')
    expect((await p.go('GET', '')).code).toBe('SESSION_CLOSED')
    expect((await ask('GET', '/table-session', undefined, { 'x-table-token': newToken() })).code).toBe('UNAUTHENTICATED')
  })
})

describe('ordering together', () => {
  it('T-23: everybody changes only their own dishes, and never those of another table', async () => {
    const { phones: [a, b] } = await seated('Nour', 'Rita'), other = await seated('Karim'), mine = need((await puts(a)).items[0]), version = async () => (await look(a)).cart?.version ?? 0
    expect(mine.guestName).toBe('Nour')
    expect((await need(b).go('PATCH', `/items/${mine.id}`, { quantity: 3, cartVersion: await version() })).code).toBe('FORBIDDEN')
    expect((await need(b).go('DELETE', `/items/${mine.id}?cartVersion=${await version()}`)).code).toBe('FORBIDDEN')
    expect((await other.phones[0].go('DELETE', `/items/${mine.id}?cartVersion=${(await look(other.phones[0])).cart?.version}`)).code).toBe('NOT_FOUND')
    expect((await a.go<Cart>('PATCH', `/items/${mine.id}`, { quantity: 3, cartVersion: await version() })).json.items[0]?.quantity).toBe(3)
    expect((await a.go<Cart>('DELETE', `/items/${mine.id}?cartVersion=${await version()}`)).json.items).toEqual([])
    expect((await a.go('POST', '/rounds', { cartVersion: await version() })).code).toBe('CART_EMPTY')
  })
  it('BR-41 and BR-42: two press send at once: one order, that waits for the waiter, and the next round does not', async () => {
    const { id, t, phones: [a, b] } = await seated('Nour', 'Rita')
    await puts(a); await puts(need(b))
    const cartVersion = (await look(a)).cart?.version, both = await Promise.all([a, need(b)].map((p) => p.go<Round>('POST', '/rounds', { cartVersion })))
    expect(both.map((x) => x.code ?? 'ok').toSorted()).toEqual(['CART_VERSION_CONFLICT', 'ok'])
    const one = await look(a)
    expect([one.rounds.map((r) => [r.status, r.roundNumber, r.tableNumber]), one.rounds[0]?.items.map((i) => i.guestName), one.cart?.items, one.bill.totals.totalMinor]).toEqual([[['PENDING', 1, t.number]], ['Nour', 'Rita'], [], 0])
    expect((await a.go('POST', '/shares', { mode: 'FULL' })).code).toBe('NOTHING_LEFT_TO_PAY')
    expect((await staff('chef', 'POST', `/staff/table-sessions/${id}/approve`)).code).toBe('FORBIDDEN')
    const seen = await staff('waiter', 'POST', `/staff/table-sessions/${id}/approve`)
    expect([seen.json.approved, seen.json.rounds[0]?.status, seen.json.guests.some((g) => g.isMe)]).toEqual([true, 'CONFIRMED', false])
    await puts(a)
    expect(await sends(a)).toMatchObject({ status: 'CONFIRMED', roundNumber: 2 })
  })
  it('hears within 2 seconds what the others do', async () => {
    const { phones: [a, b] } = await seated('Nour', 'Rita'), stop = new AbortController(), res = await fetch(`${s.base}/table-session/events`, { headers: a.by, signal: stop.signal }), reader = need(res.body ?? undefined).getReader()
    let text = ''
    const reading = (async () => { try { for (;;) { const { done, value } = await reader.read(); if (done) return; text += new TextDecoder().decode(value) } } catch { /* stopped by the test */ } })()
    await puts(need(b))
    await expect.poll(() => text, { timeout: 2_000 }).toContain('event: table.updated')
    expect(text).not.toContain('Rita')
    stop.abort()
    await reading
  })
})

describe('AC-17 and AC-18: a table of four from scan to closed', () => {
  it('four phones, one ticket with four names, four ways to pay, and the parts add up', async () => {
    const { id, t, phones } = await seated('Nour', 'Rita', 'Karim', 'Sami'), [a, b, c, d] = phones as [Phone, Phone, Phone, Phone]
    for (const p of phones) await puts(p)
    const { id: orderId } = await sends(b)
    await staff('waiter', 'POST', `/staff/table-sessions/${id}/approve`)
    const queue = (await staff<{ items: { orderNumber: string; tableNumber: string | null; guestName: string | null }[] }>('chef', 'GET', '/staff/kitchen/queue')).json.items.filter((x) => x.tableNumber === t.number)
    expect([queue.length, new Set(queue.map((x) => x.orderNumber)).size, queue.map((x) => x.guestName).toSorted()]).toEqual([4, 1, ['Karim', 'Nour', 'Rita', 'Sami']])
    expect((await staff('waiter', 'POST', `/staff/table-sessions/${id}/close`)).code).toBe('BILL_NOT_SETTLED')
    const { bill } = await look(a), total = bill.totals.totalMinor, own = (p: Phone) => need(bill.items.find((i) => i.guestId === p.id)).orderItemId
    expect([bill.remainingMinor, sum(bill.items.map((i) => i.lineTotalMinor))]).toEqual([total, total])

    // By dish, by a whole amount, an equal part, and the rest.
    const first = await a.go<Share>('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: own(a) }] })
    expect([first.status, first.json.status, first.json.label, first.json.items.length]).toEqual([201, 'LOCKED', 'Nour', 1])
    expect((await b.go('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: own(a) }] })).code).toBe('ITEM_ALREADY_CLAIMED')
    const second = (await b.go<Share>('POST', '/shares', { mode: 'AMOUNT', amountMinor: 500 })).json, third = (await c.go<Share>('POST', '/shares', { mode: 'EQUAL', people: 4 })).json, rest = (await d.go<Share>('POST', '/shares', { mode: 'FULL' })).json
    expect(sum([first.json, second, third, rest].map((x) => x.amountMinor))).toBe(total)
    expect((await look(d)).bill).toMatchObject({ reservedMinor: total, paidMinor: 0, remainingMinor: total })
    expect((await b.go('DELETE', `/shares/${first.json.id}`)).code).toBe('NOT_FOUND')

    // Cash, with a tip: the waiter is called, and the money goes into the drawer.
    const asks = await a.go<{ status: string }>('POST', `/shares/${first.json.id}/pay`, { method: 'CASH_AT_TABLE', tipMinor: 100 }), calls = async () => (await staff<{ items: Call[] }>('waiter', 'GET', '/staff/service-requests')).json.items.filter((x) => x.tableNumber === t.number)
    expect([asks.json.status, (await calls()).map((x) => [x.type, x.shareId])]).toEqual(['PENDING', [['CASH', first.json.id]]])
    expect((await cash(first.json.id, first.json.amountMinor)).code).toBe('AMOUNT_TOO_LOW')
    expect((await cash(first.json.id, first.json.amountMinor + 100)).json.payment.status).toBe('CAPTURED')
    expect([await calls(), (await a.go('DELETE', `/shares/${first.json.id}`)).code]).toEqual([[], 'SHARE_LOCKED'])
    // On the phone: nobody can change it while the money is on its way.
    const whish = await b.go<{ paymentId: string; redirectUrl?: string }>('POST', `/shares/${second.id}/pay`, { method: 'WHISH', tipMinor: 0 })
    expect([whish.status, whish.json.redirectUrl?.includes('/pay/')]).toEqual([200, true])
    expect([(await b.go('DELETE', `/shares/${second.id}`)).code, (await b.go('POST', '/shares', { mode: 'FULL' })).code]).toEqual(['SHARE_LOCKED', 'SHARE_LOCKED'])
    await s.db.apart.payment.update({ where: { id: whish.json.paymentId }, data: { status: 'FAILED', nextCheckAt: null } })
    // It failed: the same part again, now with the QR code of the restaurant.
    await s.db.apart.setting.update({ where: { key: 'payments.whishQrText' }, data: { value: 'pay-here' } })
    const qr = await b.go<{ paymentId: string; qrText?: string }>('POST', `/shares/${second.id}/pay`, { method: 'WHISH_QR', tipMinor: 0 })
    expect(qr.json.qrText).toBe('pay-here')
    expect((await staff('cashier', 'POST', `/staff/payments/${qr.json.paymentId}/confirm`)).status).toBe(200)
    for (const x of [third, rest]) expect((await cash(x.id, x.amountMinor)).json.payment.status).toBe('CAPTURED')

    const paid = (await look(a)).bill
    expect([paid.remainingMinor, paid.paidMinor, paid.totals.tipMinor, paid.shares.map((x) => x.status)]).toEqual([0, total, 100, Array(4).fill('PAID')])
    const closed = await staff('waiter', 'POST', `/staff/table-sessions/${id}/close`)
    expect([closed.json.status, closed.json.rounds.map((r) => r.status)]).toEqual(['CLOSED', ['DELIVERED']])
    expect((await a.go('GET', '')).code).toBe('SESSION_CLOSED')
    expect((await s.db.apart.order.findUniqueOrThrow({ where: { id: orderId } })).completedAt).not.toBeNull()
    // The table is free for the next people, with another basket and another code.
    expect((await join(t.qrToken, 'Nour')).party.id).not.toBe(id)
  })
})

describe('the parts of a bill', () => {
  it('BR-43: many take the same dish at once, one gets it', async () => {
    const { phones } = await eating('a', 'b', 'c', 'd'), dish = need((await look(phones[0])).bill.items[0]).orderItemId
    const all = await Promise.all(phones.map((p) => p.go('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: dish }] })))
    expect(all.map((x) => x.code ?? 'ok').toSorted()).toEqual([...Array(3).fill('ITEM_ALREADY_CLAIMED') as string[], 'ok'])
  })
  it('three share the whole bill at the same moment, to the cent', async () => {
    const { phones } = await eating('a', 'b', 'c'), all = await Promise.all(phones.map((p) => p.go<Share>('POST', '/shares', { mode: 'EQUAL', people: 3 }))), { bill } = await look(phones[0])
    expect([sum(all.map((x) => x.json.amountMinor)), bill.reservedMinor]).toEqual([bill.totals.totalMinor, bill.totals.totalMinor])
    expect(Math.max(...all.map((x) => x.json.amountMinor)) - Math.min(...all.map((x) => x.json.amountMinor))).toBeLessThan(2)
  })
  it('BR-45: after ten minutes the dishes are free, and who comes back late pays only what nobody took', async () => {
    const { phones: [a, b], id } = await eating('Nour', 'Rita'), one = (await a.go<Share>('POST', '/shares', { mode: 'FULL' })).json, late = () => s.db.apart.billShare.updateMany({ where: { sessionId: id, status: 'LOCKED' }, data: { lockedUntil: new Date(Date.now() - 1_000) } })
    expect((await need(b).go('POST', '/shares', { mode: 'FULL' })).code).toBe('NOTHING_LEFT_TO_PAY')
    await late()
    expect((await a.go('POST', `/shares/${one.id}/pay`, { method: 'CASH_AT_TABLE', tipMinor: 0 })).status).toBe(200)
    await late()
    const two = await need(b).go<Share>('POST', '/shares', { mode: 'FULL' })
    expect(two.json.amountMinor).toBe(one.amountMinor)
    expect((await a.go('POST', `/shares/${one.id}/pay`, { method: 'CASH_AT_TABLE', tipMinor: 0 })).code).toBe('ITEM_ALREADY_CLAIMED')
    expect((await cash(one.id, one.amountMinor)).code).toBe('ORDER_STATE_INVALID')
    expect((await need(b).go('DELETE', `/shares/${two.json.id}`)).status).toBe(204)
    expect((await look(a)).bill.reservedMinor).toBe(0)
  })
  it('the till splits for people without a phone, and only guests of this party', async () => {
    const { id, phones: [a] } = await eating('Nour', 'Rita'), other = await seated('Karim'), go = (body: object, who = 'cashier') => staff<Share>(who, 'POST', `/staff/table-sessions/${id}/shares`, body)
    expect((await go({ mode: 'EQUAL', people: 2, guestId: other.phones[0].id })).details).toEqual({ fields: [{ field: 'guestId', rule: 'unknown' }] })
    expect((await go({ mode: 'FULL' }, 'chef')).code).toBe('FORBIDDEN')
    const [x, y] = [(await go({ mode: 'EQUAL', people: 2, guestId: a.id })).json, (await go({ mode: 'FULL' })).json], { json } = await staff<Bill>('cashier', 'GET', `/staff/table-sessions/${id}/bill`)
    expect([x.label, y.label, x.amountMinor + y.amountMinor, json.shares.length]).toEqual(['Nour', 'Table', json.totals.totalMinor, 2])
  })
  it('a part that a waiter made is paid with the QR code of the restaurant, tip included, without a drawer', async () => {
    const { id, phones: [a] } = await eating('Nour'), share = (await staff<Share>('waiter', 'POST', `/staff/table-sessions/${id}/shares`, { mode: 'FULL', guestId: a.id })).json, qr = (body: object) => staff<{ status: string; method: string; amountMinor: number }>('waiter', 'POST', '/staff/payments/qr', { billShareId: share.id, ...body })
    await s.db.apart.setting.update({ where: { key: 'payments.whishQrText' }, data: { value: 'pay-here' } })
    const done = await qr({ tipMinor: 150 })
    expect([done.status, done.json.status, done.json.method, done.json.amountMinor], JSON.stringify(done.json)).toEqual([200, 'CAPTURED', 'WHISH_QR', share.amountMinor + 150])
    const { bill } = await look(a)
    expect([bill.remainingMinor, bill.totals.tipMinor, bill.shares[0]?.status, (await qr({})).code]).toEqual([0, 150, 'PAID', 'ALREADY_PAID'])
  })
})

describe('a bill that is corrected', () => {
  const adjust = async (x: { id: string }, body: object) => { const { id } = need((await staff('manager', 'GET', `/staff/table-sessions/${x.id}`)).json.rounds[0]); return staff<object>('manager', 'POST', `/staff/orders/${id}/adjustments`, { reason: 'Sorry', ...body }) }
  const items = async (p: Phone) => { const { bill } = await look(p); return { left: bill.remainingMinor, of: (guestId: string) => need(bill.items.find((i) => i.guestId === guestId)) } }
  it('a gift costs its guest nothing and nobody else more', async () => {
    const x = await eating('Nour', 'Rita'), [nour, rita] = x.phones, before = await items(nour)
    expect((await adjust(x, { type: 'COMP', orderItemId: before.of(nour.id).orderItemId })).status).toBe(201)
    const after = await items(nour), hers = before.of(need(rita).id).lineTotalMinor
    expect([after.of(nour.id).lineTotalMinor, after.of(need(rita).id).lineTotalMinor, after.left]).toEqual([0, hers, hers])
    const share = await need(rita).go<{ id: string; amountMinor: number }>('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: after.of(need(rita).id).orderItemId }] })
    expect([share.status, share.json.amountMinor], JSON.stringify(share.json)).toEqual([201, hers])
    await cash(share.json.id, hers)
    expect((await staff('waiter', 'POST', `/staff/table-sessions/${x.id}/close`)).json.status).toBe('CLOSED')
    expect((await adjust(x, { type: 'DISCOUNT', amountMinor: 1 })).code).toBe('SESSION_CLOSED')
  })
  it('what somebody pays or has paid stays; too much paid goes back, and not to the others', async () => {
    const x = await eating('Nour', 'Rita'), [nour, rita] = x.phones, bill = await items(nour), one = bill.of(nour.id), two = bill.of(need(rita).id)
    const share = (await nour.go<{ id: string; amountMinor: number }>('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: one.orderItemId }] })).json
    expect([(await adjust(x, { type: 'VOID', orderItemId: one.orderItemId })).code, (await adjust(x, { type: 'DISCOUNT', amountMinor: 1 })).code]).toEqual(['SHARE_LOCKED', 'SHARE_LOCKED'])
    await cash(share.id, share.amountMinor)
    expect((await adjust(x, { type: 'VOID', orderItemId: one.orderItemId })).code).toBe('ALREADY_PAID')
    // More off than what is still open: the rest comes out of what was paid.
    expect((await adjust(x, { type: 'DISCOUNT', amountMinor: two.lineTotalMinor + 70 })).status).toBe(201)
    const refunds = await s.db.apart.refund.findMany({ where: { payment: { billShareId: share.id } } })
    expect([(await items(nour)).left, refunds.map((r) => [r.status, r.amountMinor])]).toEqual([0, [['REQUESTED', 70n]]])
  })
  const refundsOf = async (id: string) => (await s.db.apart.refund.findMany({ where: { payment: { billShareId: id } }, orderBy: { id: 'asc' } })).map((r) => Number(r.amountMinor))
  const takes = async (p: Phone, orderItemId: string) => (await p.go<{ id: string; amountMinor: number }>('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId }] })).json
  it('money goes back to who paid that round, not to who paid last', async () => {
    const x = await eating('Omar', 'Lina'), [omar, lina] = x.phones, first = (await items(omar)).of(omar.id)
    await puts(need(lina)); await sends(need(lina))
    const { rounds } = await look(omar), second = need(need(rounds.find((r) => r.roundNumber === 2)).items[0]), one = await takes(omar, first.orderItemId), other = (await look(omar)).bill.items.find((i) => i.guestId === need(lina).id && i.orderItemId !== second.id)
    await cash(one.id, one.amountMinor)
    const two = await takes(need(lina), second.id), three = await (async () => { await cash(two.id, two.amountMinor); return takes(need(lina), need(other).orderItemId) })()
    await cash(three.id, three.amountMinor)
    // Both paid half of the first round, so both get half. The second round has nothing to do with it.
    expect((await adjust(x, { type: 'DISCOUNT', amountMinor: 500 })).status).toBe(201)
    expect([await refundsOf(one.id), await refundsOf(two.id), await refundsOf(three.id)]).toEqual([[250], [], [250]])
  })
  it('nobody pays the old price: a part whose time is over ends with the correction', async () => {
    const x = await eating('Omar'), [omar] = x.phones, dish = (await items(omar)).of(omar.id), old = await takes(omar, dish.orderItemId)
    await s.db.apart.billShare.update({ where: { id: old.id }, data: { lockedUntil: new Date(Date.now() - 1_000) } })
    expect((await adjust(x, { type: 'DISCOUNT', amountMinor: 500 })).status).toBe(201)
    expect((await cash(old.id, old.amountMinor)).code).toBe('ORDER_STATE_INVALID')
    expect((await takes(omar, dish.orderItemId)).amountMinor).toBe(old.amountMinor - 500)
  })
  it('the same money does not go back twice', async () => {
    const x = await eating('Omar'), [omar] = x.phones, share = await takes(omar, (await items(omar)).of(omar.id).orderItemId)
    await cash(share.id, share.amountMinor)
    const { id } = await s.db.apart.payment.findFirstOrThrow({ where: { billShareId: share.id, status: 'CAPTURED' } })
    expect((await staff('manager', 'POST', `/staff/payments/${id}/refunds`, { amountMinor: 500, reason: 'Cold' })).status).toBe(201)
    await adjust(x, { type: 'DISCOUNT', amountMinor: 500 })
    expect(await refundsOf(share.id)).toEqual([500])
    await adjust(x, { type: 'DISCOUNT', amountMinor: 120 })
    expect(await refundsOf(share.id)).toEqual([500, 120])
  })
  const stop = async (orderId: string) => (await staff('manager', 'POST', `/staff/orders/${orderId}/cancel`, { reason: 'The oven broke' })).code ?? (await s.db.apart.order.findUniqueOrThrow({ where: { id: orderId } })).status
  it('a round that is cancelled goes back to who paid it, and what is still open costs nothing', async () => {
    const x = await eating('Omar', 'Lina'), [omar, lina] = x.phones, first = need((await look(omar)).rounds[0])
    await puts(omar)
    const second = await sends(omar), one = await takes(omar, need(first.items.find((i) => i.guestId === omar.id)).id)
    // Omar pays now, so nothing changes under his hands.
    expect(await stop(first.id)).toBe('SHARE_LOCKED')
    await cash(one.id, one.amountMinor)
    const two = await takes(omar, need(second.items[0]).id)
    await cash(two.id, two.amountMinor)
    expect(await stop(first.id)).toBe('CANCELLED')
    expect([await refundsOf(one.id), await refundsOf(two.id)]).toEqual([[one.amountMinor], []])
    expect((await look(need(lina))).bill).toMatchObject({ remainingMinor: 0, paidMinor: two.amountMinor, totals: { totalMinor: two.amountMinor } })
    // Later the other round gets cheaper too. That is other money.
    expect((await staff('manager', 'POST', `/staff/orders/${second.id}/adjustments`, { type: 'DISCOUNT', amountMinor: 100, reason: 'Sorry' })).status).toBe(201)
    expect([await refundsOf(one.id), await refundsOf(two.id)]).toEqual([[one.amountMinor], [100]])
  })
  it('one part for two rounds: each goes back once, whichever is corrected first', async () => {
    const x = await eating('Omar'), [omar] = x.phones, first = need((await look(omar)).rounds[0])
    await puts(omar)
    const second = await sends(omar), all = (await omar.go<Share>('POST', '/shares', { mode: 'FULL' })).json
    await cash(all.id, all.amountMinor)
    expect(await stop(first.id)).toBe('CANCELLED')
    await staff('manager', 'POST', `/staff/orders/${second.id}/adjustments`, { type: 'DISCOUNT', amountMinor: 100, reason: 'Sorry' })
    expect(await refundsOf(all.id)).toEqual([first.totals.totalMinor, 100])
  })
  it('nobody pays for a round that is cancelled: a part whose time is over ends with it', async () => {
    const x = await eating('Omar'), [omar] = x.phones, round = need((await look(omar)).rounds[0]), old = (await omar.go<Share>('POST', '/shares', { mode: 'FULL' })).json
    await s.db.apart.billShare.update({ where: { id: old.id }, data: { lockedUntil: new Date(Date.now() - 1_000) } })
    expect(await stop(round.id)).toBe('CANCELLED')
    expect((await cash(old.id, old.amountMinor)).code).toBe('ORDER_STATE_INVALID')
  })
  it('cash and a cancelled round at the same moment: the money is taken and asked back, or not taken', async () => {
    for (let n = 0; n < 6; n++) {
      const x = await eating('Omar'), [omar] = x.phones, round = need((await look(omar)).rounds[0]), share = (await omar.go<Share>('POST', '/shares', { mode: 'FULL' })).json
      await s.db.apart.billShare.update({ where: { id: share.id }, data: { lockedUntil: new Date(Date.now() - 1_000) } })
      const [paid, ended] = await Promise.all([cash(share.id, share.amountMinor), stop(round.id)])
      expect(ended).toBe('CANCELLED')
      expect([paid.code ?? paid.status, await refundsOf(share.id)]).toEqual(paid.status === 200 ? [200, [share.amountMinor]] : ['ORDER_STATE_INVALID', []])
    }
  })
  it('a wrong amount from Whish keeps its part of the bill until it has been sent back', async () => {
    const x = await eating('Omar', 'Lina'), [omar, lina] = x.phones, dish = (await items(omar)).of(omar.id).orderItemId, share = await takes(omar, dish), pay = (method: string) => omar.go('POST', `/shares/${share.id}/pay`, { method, tipMinor: 0 })
    expect((await pay('WHISH')).status).toBe(200)
    const { id } = await s.db.apart.payment.findFirstOrThrow({ where: { billShareId: share.id } })
    await s.app.get(Books).settle(id, { status: 'CAPTURED', amountMinor: 1n, currency: 'USD' })
    await s.db.apart.billShare.update({ where: { id: share.id }, data: { lockedUntil: new Date(Date.now() - 1_000) } })
    const round = need((await look(omar)).rounds[0]).id
    expect([(await pay('CASH_AT_TABLE')).code, (await cash(share.id, share.amountMinor)).code, (await omar.go('DELETE', `/shares/${share.id}`)).code, (await omar.go('POST', '/shares', { mode: 'FULL' })).code]).toEqual(Array(4).fill('WRONG_AMOUNT'))
    expect([(await adjust(x, { type: 'DISCOUNT', amountMinor: 50 })).code, await stop(round), (await staff('manager', 'POST', `/staff/table-sessions/${x.id}/close`, { reason: 'Late' })).code]).toEqual(Array(3).fill('WRONG_AMOUNT'))
    expect((await need(lina).go('POST', '/shares', { mode: 'BY_ITEM', orderItems: [{ orderItemId: dish }] })).code).toBe('ITEM_ALREADY_CLAIMED')
    expect((await staff<{ status: string }>('manager', 'POST', `/staff/payments/${id}/sent-back`, { amountMinor: 1, currency: 'USD', reason: 'Sent back' })).json.status).toBe('FAILED')
    expect((await cash(share.id, share.amountMinor)).json.payment.status).toBe('CAPTURED')
  })
  it('the bill says how much went back to whom, once it did, and never who asked or why', async () => {
    const x = await eating('Omar', 'Lina'), [omar, lina] = x.phones, share = await takes(omar, (await items(omar)).of(omar.id).orderItemId), other = await takes(need(lina), (await items(omar)).of(need(lina).id).orderItemId)
    const back = async (p: Phone) => { const { shares } = (await look(p)).bill; return [share.id, other.id].map((id) => shares.find((q) => q.id === id)?.refundedMinor) }
    await cash(share.id, share.amountMinor + 200, { tipMinor: 200 }); await cash(other.id, other.amountMinor)
    const { id } = await s.db.apart.payment.findFirstOrThrow({ where: { billShareId: share.id, status: 'CAPTURED' } }), asked = await staff<{ id: string }>('manager', 'POST', `/staff/payments/${id}/refunds`, { amountMinor: 500, reason: 'A hair in it' })
    // Somebody still has to agree.
    expect([asked.status, await back(omar)]).toEqual([201, [0, 0]])
    expect((await staff('manager 2', 'POST', '/staff/cash-shifts', { branchId: beirut, openingFloat: { USD: '5000', LBP: '0' } })).status).toBeLessThan(300)
    expect((await staff<{ status: string }>('manager 2', 'POST', `/staff/refunds/${asked.json.id}/approve`)).json.status).toBe('SUCCEEDED')
    expect([await back(omar), await back(need(lina))]).toEqual([[500, 0], [500, 0]])
    expect(JSON.stringify(await look(omar))).not.toMatch(/A hair in it|Test manager/)
    // The rest too, with the tip.
    await s.db.transaction(() => s.app.get(Books).giveBack(id, 'All of it'))
    expect(await back(omar)).toEqual([share.amountMinor + 200, 0])
  })
  it('money that came too late and went back was never the money of this part', async () => {
    const x = await eating('Omar'), [omar] = x.phones, share = await takes(omar, (await items(omar)).of(omar.id).orderItemId)
    expect((await omar.go('POST', `/shares/${share.id}/pay`, { method: 'WHISH', tipMinor: 0 })).status).toBe(200)
    const late = await s.db.apart.payment.findFirstOrThrow({ where: { billShareId: share.id } })
    await s.app.get(Books).settle(late.id, { status: 'FAILED' })
    expect((await cash(share.id, share.amountMinor)).status).toBe(200)
    // Whish took it after all, and it has gone back.
    await s.db.apart.payment.update({ where: { id: late.id }, data: { status: 'CANCELLED', capturedAt: new Date(), refundedMinor: late.amountMinor } })
    expect((await look(omar)).bill.shares).toMatchObject([{ id: share.id, status: 'PAID', refundedMinor: 0 }])
  })
  it('the tip that the guest changes at that moment is the tip that is paid', async () => {
    const x = await eating('Omar'), [omar] = x.phones, share = (await omar.go<Share>('POST', '/shares', { mode: 'FULL' })).json
    let taken: ReturnType<typeof cash> | undefined
    await s.db.apart.$transaction(async (tx) => {
      await tx.billShare.update({ where: { id: share.id }, data: { tipMinor: 200 } })
      taken = cash(share.id, share.amountMinor + 1_000)
      await new Promise((done) => setTimeout(done, 400))
    })
    expect((await need(taken)).status).toBe(200)
    expect(await s.db.apart.payment.findFirst({ where: { billShareId: share.id, status: 'CAPTURED' } })).toMatchObject({ amountMinor: BigInt(share.amountMinor + 200) })
  })
})

describe('waiters', () => {
  it('open a table without a phone; the first guest needs no code and nobody has to approve', async () => {
    const t = await table(), open = () => staff('waiter', 'POST', `/staff/tables/${t.id}/session`, {}), one = await open()
    expect([one.status, one.json.approved, one.json.guests]).toEqual([200, true, []])
    expect((await open()).code).toBe('TABLE_OCCUPIED')
    expect((await staff('waiter', 'POST', `/staff/tables/${(await table()).id}/session`, { waiterUserId: newId() })).details).toEqual({ fields: [{ field: 'waiterUserId', rule: 'unknown' }] })
    const { phone, party } = await join(t.qrToken, 'Nour')
    expect(party.id).toBe(one.json.id)
    await puts(phone)
    expect((await sends(phone)).status).toBe('CONFIRMED')
  })
  it('add a guest without a phone, who gets a part of the bill; a table with money owed closes only with a reason, by a manager', async () => {
    const { id, phones: [a] } = await eating('Nour'), named = await staff('waiter', 'POST', `/staff/table-sessions/${id}/guests`, { displayName: 'Grandma' }), her = need(named.json.guests[1]), close = (who: string, body?: object) => staff(who, 'POST', `/staff/table-sessions/${id}/close`, body)
    expect([named.status, her.displayName, her.colorIndex]).toEqual([201, 'Grandma', 1])
    expect((await staff('waiter', 'POST', `/staff/table-sessions/${id}/guests`, { displayName: 'nour' })).details).toEqual({ fields: [{ field: 'displayName', rule: 'taken' }] })
    expect((await staff('waiter', 'GET', `/staff/table-sessions/${id}`)).json.guests.length).toBe(2)
    const share = (await staff<Share>('cashier', 'POST', `/staff/table-sessions/${id}/shares`, { mode: 'AMOUNT', amountMinor: 100, guestId: her.id })).json, left = (await look(a)).bill.remainingMinor - 100
    expect([share.label, share.amountMinor, (await cash(share.id, 100)).status]).toEqual(['Grandma', 100, 200])
    expect([(await close('waiter', { reason: 'They ran' })).code, (await close('manager')).code]).toEqual(['BILL_NOT_SETTLED', 'BILL_NOT_SETTLED'])
    expect((await close('manager', { reason: 'They ran' })).json.status).toBe('CLOSED')
    expect((await s.db.apart.auditLog.findFirstOrThrow({ where: { action: 'table.closed', entityId: id } })).changes).toMatchObject({ writtenOffMinor: String(left), reason: 'They ran' })
  })
  it('the till may see a party, add a guest and close the table, but not approve or move it', async () => {
    const { id } = await seated('Nour'), go = (who: string, method: string, path: string, body?: object) => staff(who, method, `/staff/table-sessions/${id}${path}`, body)
    expect([(await go('cashier', 'POST', '/approve')).code, (await go('cashier', 'POST', '/move', { tableId: newId() })).code, (await go('chef', 'GET', '')).code]).toEqual(Array(3).fill('FORBIDDEN'))
    expect([(await go('cashier', 'GET', '')).status, (await go('cashier', 'POST', '/guests', { displayName: 'Grandma' })).status, (await go('cashier', 'POST', '/close')).json.status]).toEqual([200, 201, 'CLOSED'])
  })
  it('see all open parties at once, exactly as one by one, and those closed since then', async () => {
    const since = new Date().toISOString(), one = await eating('Nour', 'Karim'), two = await seated('Hala'), gone = await seated('Rami'), here = [one.id, two.id, gone.id]
    await staff('waiter', 'POST', `/staff/table-sessions/${one.id}/guests`, { displayName: 'Grandma' })
    await staff('waiter', 'POST', `/staff/table-sessions/${gone.id}/close`)
    const list = async (query = '', who = 'waiter') => { const a = await staff<{ items: Party[] }>(who, 'GET', `/staff/table-sessions${query}`); expect(a.status, JSON.stringify(a.json)).toBe(200); return a.json.items.filter((p) => here.includes(p.id)) }
    const open = await list(), all = await list(`?closedSince=${since}`, 'cashier')
    expect([open.map((p) => p.id), all.map((p) => p.id), all.map((p) => p.closedAt === null)]).toEqual([[one.id, two.id], here, [true, true, false]])
    for (const p of all) expect(p).toEqual((await staff('waiter', 'GET', `/staff/table-sessions/${p.id}`)).json)
    const [first] = open
    expect(first?.guests.map((g) => [g.displayName, g.byStaff])).toEqual([['Nour', false], ['Karim', false], ['Grandma', true]])
    expect(first?.rounds.flatMap((x) => x.items.map((i) => i.guestId === first.guests.find((g) => g.displayName === i.guestName)?.id))).not.toContain(false)
    expect(first?.bill.totals.totalMinor).toBeGreaterThan(0)
    expect(Date.parse(first?.openedAt ?? '')).toBeGreaterThanOrEqual(Date.parse(since))
    expect((await staff('waiter', 'GET', '/staff/table-sessions?closedSince=2020-01-01T00:00:00Z')).details).toEqual({ fields: [{ field: 'closedSince', rule: 'range' }] })
    expect((await staff('chef', 'GET', '/staff/table-sessions')).code).toBe('FORBIDDEN')
  })
  it('the guest changed their mind: the till frees the dishes at once, but not what is paid or being paid', async () => {
    const { id, phones: [a] } = await eating('Nour'), free = (share: string, who = 'cashier', party = id) => staff(who, 'DELETE', `/staff/table-sessions/${party}/shares/${share}`), left = async () => (await look(a)).bill.remainingMinor - (await look(a)).bill.reservedMinor
    const before = await left(), share = (await a.go<Share>('POST', '/shares', { mode: 'FULL' })).json
    expect((await a.go('POST', `/shares/${share.id}/pay`, { method: 'CASH_AT_TABLE', tipMinor: 0 })).status).toBeLessThan(300)
    const calls = async () => (await staff<{ items: Call[] }>('waiter', 'GET', '/staff/service-requests')).json.items.filter((c) => c.sessionId === id)
    expect((await calls()).map((c) => [c.type, c.guestName, c.shareId])).toEqual([['CASH', 'Nour', share.id]])
    const other = await seated('Karim')
    expect([(await free(share.id, 'chef')).code, (await free(share.id, 'cashier', other.id)).code, (await free(newId())).code]).toEqual(['FORBIDDEN', 'NOT_FOUND', 'NOT_FOUND'])
    expect([(await free(share.id)).status, (await free(share.id)).status, await calls(), await left()]).toEqual([204, 204, [], before])
    const paid = (await a.go<Share>('POST', '/shares', { mode: 'AMOUNT', amountMinor: 100 })).json
    expect([(await cash(paid.id, 100)).status, (await free(paid.id)).code]).toEqual([200, 'SHARE_LOCKED'])
    const whish = (await a.go<Share>('POST', '/shares', { mode: 'AMOUNT', amountMinor: 100 })).json
    expect((await a.go('POST', `/shares/${whish.id}/pay`, { method: 'WHISH', tipMinor: 0 })).status).toBeLessThan(300)
    expect((await free(whish.id)).code).toBe('SHARE_LOCKED')
  })
  it('move a party with everything, not onto others', async () => {
    const { id, phones: [a], t } = await eating('Nour'), busy = await seated('Karim'), free = await table(), move = (tableId: string) => staff('waiter', 'POST', `/staff/table-sessions/${id}/move`, { tableId })
    expect((await move(busy.t.id)).code).toBe('TABLE_OCCUPIED')
    expect((await move(free.id)).json.tableNumber).toBe(free.number)
    expect([(await look(a)).tableNumber, (await look(a)).rounds[0]?.tableNumber]).toEqual([free.number, free.number])
    expect((await ask<{ isTaken: boolean }>('GET', `/tables/${t.qrToken}`)).json.isTaken).toBe(false)
  })
  it('hear a call once, and say when it is done; the floor shows it', async () => {
    const { t, phones: [a] } = await seated('Nour'), call = (body: object) => a.go<Call>('POST', '/requests', body), one = await call({ type: 'WATER', note: 'cold' })
    expect([(await call({ type: 'WATER' })).json.id, one.json.tableNumber, one.json.status, one.json.note, one.json.guestName]).toEqual([one.json.id, t.number, 'OPEN', 'cold', 'Nour'])
    const state = async () => (await staff<{ items: { id: string; state: string }[] }>('waiter', 'GET', '/staff/tables')).json.items.find((x) => x.id === t.id)?.state
    expect(await state()).toBe('NEEDS_HELP')
    expect((await call({ type: 'CASH', shareId: newId() })).details).toEqual({ fields: [{ field: 'shareId', rule: 'unknown' }] })
    expect((await staff<Call>('waiter', 'POST', `/staff/service-requests/${one.json.id}/done`)).json.status).toBe('DONE')
    expect(await state()).toBe('ORDERING')
    expect([(await call({ type: 'BILL' })).status, await state(), (await look(a)).status]).toEqual([200, 'BILL', 'BILLING'])
  })
  it('of another branch see nothing', async () => {
    const q = s.db.apart, branchId = (await q.branch.findFirstOrThrow({ where: { id: { not: beirut } } })).id, t = await table({ branchId }), id = newId()
    await q.tableSession.create({ data: { id, tableId: t.id, joinCode: '1234' } })
    const all = await Promise.all([staff('waiter', 'POST', `/staff/tables/${t.id}/session`, {}), staff('waiter', 'POST', `/staff/table-sessions/${id}/approve`), staff('waiter', 'POST', `/staff/table-sessions/${id}/close`), staff('cashier', 'GET', `/staff/table-sessions/${id}/bill`), staff('cashier', 'POST', `/staff/table-sessions/${id}/shares`, { mode: 'FULL' })])
    expect(all.map((x) => x.code)).toEqual(Array(5).fill('NOT_FOUND'))
  })
  it('a party that leaves before the waiter came costs nothing, and the kitchen never hears of it', async () => {
    const { id, phones: [a] } = await seated('Nour')
    await puts(a); await sends(a)
    const closed = await staff('waiter', 'POST', `/staff/table-sessions/${id}/close`)
    expect([closed.json.status, closed.json.rounds.map((r) => r.status)]).toEqual(['CLOSED', ['CANCELLED']])
  })
})
