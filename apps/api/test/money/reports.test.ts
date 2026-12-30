import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import type { Prisma } from '../../src/generated/prisma/client.ts'
import { newId } from '../../src/ids.ts'
import { dayIn } from '../../src/modules/branches/branches.rules.ts'
import { restaurant } from '../base/people.ts'

type Report = { report: string; currency: string; columns: string[]; rows: (string | number | null)[][] }
let r: Awaited<ReturnType<typeof restaurant>>, boss: Record<string, string>, manager: Record<string, string>, cashier: { id: string }
const read = (report: string, query = '?from=2026-01-04T22:00:00Z&to=2026-01-07T22:00:00Z', by = boss) => r.ask<Report>('GET', `/staff/reports/${report}${query}`, undefined, by)
const rows = async (report: string, query?: string, by?: Record<string, string>) => (await read(report, query, by)).json.rows

/** Placed and paid at the same moment. It is over: the server itself rejects old orders that still wait for an answer. */
async function sold(at: string, minor: number, more: { order?: Partial<Prisma.OrderUncheckedCreateInput>; paid?: Partial<Prisma.PaymentUncheckedCreateInput> | false; items?: { productName?: string; productNameAr?: string; otherHalfProductName?: string; quantity?: number; lineTotalMinor: bigint }[]; readyAfter?: number } = {}) {
  const id = newId(), createdAt = new Date(at), money = { currency: 'USD', createdAt }
  await r.prisma.order.create({ data: { id, branchId: r.A, status: 'DELIVERED', fulfilment: 'PICKUP', currencyExponent: 2, subtotalMinor: BigInt(minor) - BigInt(more.order?.tipMinor ?? 0), totalMinor: BigInt(minor), paymentMethod: 'WHISH', contactName: 'Lina Example', contactPhone: '+96100000001', ...money, ...more.order } })
  for (const [position, i] of (more.items ?? []).entries()) await r.prisma.orderItem.create({ data: { id: newId(), orderId: id, position, productName: 'Margherita', variantName: 'Medium', isHalal: true, basePriceMinor: 0n, unitPriceMinor: i.lineTotalMinor / BigInt(i.quantity ?? 1), quantity: 1, ...i } })
  if (more.readyAfter !== undefined) await r.prisma.orderStatusHistory.create({ data: { id: newId(), orderId: id, toStatus: 'READY', actorType: 'STAFF', createdAt: new Date(createdAt.getTime() + more.readyAfter * 60_000) } })
  if (more.paid !== false) await r.prisma.payment.create({ data: { id: newId(), orderId: id, method: 'WHISH', status: 'CAPTURED', provider: 'pretend', amountMinor: BigInt(minor), capturedAt: createdAt, ...money, ...more.paid } })
  return id
}

beforeAll(async () => {
  r = await restaurant('reports')
  boss = await r.cookie((await r.staff('owner')).id)
  const m = await r.staff('manager', r.A)
  await r.prisma.userPermissionOverride.create({ data: { userId: m.id, permissionId: (await r.prisma.permission.findUniqueOrThrow({ where: { key: 'reports.read' } })).id, effect: 'ALLOW' } })
  manager = await r.cookie(m.id)
  cashier = await r.staff('cashier', r.A)
  // 22:00 in UTC is midnight in Beirut. So this one belongs to the 5th there, and the next one to the 4th.
  await sold('2026-01-04T22:30:00Z', 1_000, { readyAfter: 10, items: [{ quantity: 2, lineTotalMinor: 800n }, { productName: 'Cola', productNameAr: 'كولا', lineTotalMinor: 200n }] })
  await sold('2026-01-04T21:59:00Z', 9_999)
  await sold('2026-01-05T10:00:00Z', 2_000, { readyAfter: 21, order: { tipMinor: 300n }, paid: { method: 'WHISH_QR', provider: 'own', collectedByUserId: cashier.id }, items: [{ otherHalfProductName: 'Funghi', lineTotalMinor: 1_700n }, { productName: 'Tiramisu', lineTotalMinor: 900n }] })
  // For later: how long it took says nothing.
  await sold('2026-01-05T10:15:00Z', 500, { readyAfter: 600, order: { scheduledFor: new Date('2026-01-05T20:00:00Z') } })
  // Everything back but 100: that is what stays of the tip.
  await sold('2026-01-07T09:00:00Z', 1_300, { order: { tipMinor: 300n }, paid: { status: 'PARTIALLY_REFUNDED', refundedMinor: 1_200n } })
  await sold('2026-01-07T09:00:00Z', 7_000, { order: { status: 'CANCELLED' }, paid: { status: 'FAILED', capturedAt: null }, items: [{ lineTotalMinor: 7_000n }] })
  await sold('2026-01-07T09:30:00Z', 400, { order: { branchId: r.B } })
  // At a table: the bill is paid in shares, not per round. One dish was taken off it.
  const table = await r.prisma.diningTable.create({ data: { id: newId(), branchId: r.A, number: '1', seats: 4, qrToken: newId() } }), session = await r.prisma.tableSession.create({ data: { id: newId(), tableId: table.id, joinCode: '1234' } })
  const round = await sold('2026-01-07T17:00:00Z', 1_500, { paid: false, order: { fulfilment: 'DINE_IN', tableSessionId: session.id, roundNumber: 1, paymentMethod: null }, items: [{ lineTotalMinor: 1_000n }, { productName: 'Cola', lineTotalMinor: 500n }] })
  const cola = await r.prisma.orderItem.findFirstOrThrow({ where: { orderId: round, productName: 'Cola' } })
  await r.prisma.orderAdjustment.create({ data: { id: newId(), orderId: round, orderItemId: cola.id, type: 'VOID', amountMinor: 500n, reason: 'Never came', createdByUserId: cashier.id } })
  const share = await r.prisma.billShare.create({ data: { id: newId(), sessionId: session.id, label: 'All', mode: 'FULL', status: 'PAID', amountMinor: 1_000n, tipMinor: 100n, currency: 'USD', paidAt: new Date() } })
  await r.prisma.payment.create({ data: { id: newId(), billShareId: share.id, method: 'WHISH_QR', status: 'CAPTURED', provider: 'own', amountMinor: 1_100n, currency: 'USD', collectedByUserId: cashier.id, capturedAt: new Date('2026-01-07T18:00:00Z') } })
}, 60_000)
beforeEach(() => r.calm())
afterAll(() => r.app.close())

it('sales: every day on the clock of the branch, also one with nothing', async () => {
  const a = await read('sales')
  expect([a.status, a.json]).toEqual([200, { report: 'sales', currency: 'USD', columns: ['date', 'salesMinor', 'tipsMinor', 'refundedMinor', 'orders', 'averageMinor', 'minutesToReady'], rows: [
    ['2026-01-05', 1_000 + 1_700 + 500, 300, 0, 3, 1_167, 16],
    ['2026-01-06', 0, 0, 0, 0, 0, null],
    ['2026-01-07', 400 + 1_000, 100 + 100, 1_200, 3, 900, null],
  ] }])
})
it('somebody of one branch counts only that branch', async () => {
  expect((await rows('sales', undefined, manager)).at(-1)).toEqual(['2026-01-07', 1_000, 200, 1_200, 2, 1_150, null])
  const here = '?from=2026-01-06T22:00:00Z&to=2026-01-07T22:00:00Z'
  expect(await rows('sales', `${here}&branchId=${r.B}`)).toEqual([['2026-01-07', 400, 0, 0, 1, 400, null]])
  expect([(await read('sales', `${here}&branchId=${r.B}`, manager)).status, (await read('sales', here, await r.cookie((await r.staff('chef', r.A)).id))).status, (await read('sales', here, {})).status]).toEqual([404, 403, 401])
})
it('how people paid, and who took it', async () => {
  expect(await rows('payments')).toEqual([['WHISH_QR', 2, 2_700, 400, 0], ['WHISH', 4, 1_900, 100, 1_200]])
  expect(await rows('staff')).toEqual([[cashier.id, (await r.prisma.user.findUniqueOrThrow({ where: { id: cashier.id } })).fullName, 2, 2_700, 400]])
})
it('dishes: by number, the dearest first when equal, without those taken off the bill or never made', async () => {
  expect(await rows('products')).toEqual([[null, 'Margherita', null, 3, 1_800], [null, 'Margherita + Funghi', null, 1, 1_700], [null, 'Tiramisu', null, 1, 900], [null, 'Cola', 'كولا', 1, 200]])
})
it('a gift was sold for nothing, and an order counts with what is really owed', async () => {
  const id = await sold('2026-02-10T10:00:00Z', 1_000, { paid: false, items: [{ lineTotalMinor: 700n }, { productName: 'Cola', lineTotalMinor: 300n }] }), day = '?from=2026-02-09T22:00:00Z&to=2026-02-10T22:00:00Z'
  const cola = await r.prisma.orderItem.findFirstOrThrow({ where: { orderId: id, productName: 'Cola' } })
  await r.prisma.orderAdjustment.create({ data: { id: newId(), orderId: id, orderItemId: cola.id, type: 'COMP', amountMinor: 300n, reason: 'Long wait', createdByUserId: cashier.id } })
  expect([await rows('products', day), await rows('sales', day)]).toEqual([[[null, 'Margherita', null, 1, 700], [null, 'Cola', null, 1, 0]], [['2026-02-10', 0, 0, 0, 1, 700, null]]])
})
it('hours: all 24', async () => {
  const all = await rows('hours')
  expect([all.length, all[0], all[1], all[12], all[19], all[20]]).toEqual([24, [0, 1, 1_000], [1, 0, 0], [12, 2, 2_200], [19, 1, 0], [20, 0, 1_000]])
  expect(all.reduce((sum, x) => sum + Number(x[2]), 0)).toBe(4_600)
})
it('the last 7 days with today when nobody says when, and the day the clocks change', async () => {
  expect((await rows('sales', '')).map((x) => x[0])).toEqual(Array.from({ length: 7 }, (_, i) => dayIn('Asia/Beirut', new Date(Date.now() - (6 - i) * 86_400_000))))
  // The night of 29 March 2026 has no midnight in Beirut: the clock goes from 23:59 to 1:00.
  await sold('2026-03-28T21:59:00Z', 100); await sold('2026-03-28T22:00:00Z', 200)
  expect((await rows('sales', '?from=2026-03-27T22:00:00Z&to=2026-03-29T21:00:00Z')).map((x) => [x[0], x[1]])).toEqual([['2026-03-28', 100], ['2026-03-29', 200]])
  expect((await Promise.all(['?from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z', '?from=2020-01-01T00:00:00Z&to=2026-01-01T00:00:00Z'].map((q) => read('sales', q)))).map((x) => x.status)).toEqual([422, 422])
})
