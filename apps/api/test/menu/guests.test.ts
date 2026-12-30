import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { guestFloors } from '../../../../packages/fixtures/src/floor.ts'
import { viewOf } from '../../../../packages/fixtures/src/branches.ts'
import { withBranches } from '../../../../packages/fixtures/src/world.ts'
import { connect } from '../../prisma/db.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'
import { screens } from '../rules/screens.ts'
import { askAgain } from './ask-again.ts'

let s: Awaited<ReturnType<typeof start>>
const read = async <T>(path: string) => { const r = await s.call('GET', path); expect(r.status, `${path}: ${r.text.slice(0, 200)}`).toBe(200); return r.json as unknown as T }
type Branch = { id: string; name: string; nameAr: string; isOpenNow: boolean; isPaused: boolean; nextOpenAt: string | null; fulfilments: string[]; paymentMethods: string[]; deliveryFeeMinor: number }
type Plan = { floors: { spots: { kind: string; name?: unknown; staffOnly?: boolean; tableId?: string }[] }[]; tables: { id: string; number: string; seats: number; isTaken: boolean }[] }
const branches = async () => (await read<{ items: Branch[] }>('/branches')).items
const branch = async (name: string) => { const b = (await branches()).find((x) => x.name === name); if (!b) throw new Error(`No branch ${name}`); return b }

beforeAll(async () => {
  const url = await freshDatabase('menu_guests'), db = connect(url)
  await seedDemo(db)
  await db.$disconnect()
  s = await start(url)
})
afterAll(() => s.app.close())

it('the restaurant, without what only staff may know', async () => {
  const r = await read<object>('/restaurant')
  expect(r).toMatchObject({ name: 'Habibizza', nameAr: 'حبيبيتزا', currency: 'USD', currencyExponent: 2, cashCurrency: 'LBP', exchangeRate: { fromCurrency: 'USD', toCurrency: 'LBP', rate: '89500' }, taxPercent: 11, pricesIncludeTax: true, payAtTable: 'END' })
})

describe('branches', () => {
  it('are the three of the demo, open day and night', async () => {
    const all = await branches()
    expect(all.map((b) => b.name)).toEqual(expect.arrayContaining(['Beirut', 'Tripoli', 'Jbeil']))
    expect(all).toHaveLength(3)
    expect(await branch('Beirut')).toMatchObject({ nameAr: 'بيروت', isOpenNow: true, nextOpenAt: null, fulfilments: ['DELIVERY', 'PICKUP', 'DINE_IN'], deliveryFeeMinor: 200 })
  })
  it('take the own QR code only when it leads somewhere, and cash only where it can be paid', async () => {
    expect((await branch('Beirut')).paymentMethods.toSorted()).toEqual(['CASH_AT_TABLE', 'CASH_ON_DELIVERY', 'CASH_ON_PICKUP', 'WHISH'])
    await s.db.apart.setting.update({ where: { key: 'payments.whishQrText' }, data: { value: 'TEST-QR' } })
    expect((await branch('Beirut')).paymentMethods).toContain('WHISH_QR')
  })
  it('paused, closed for a holiday, without delivery, hidden', async () => {
    const { id } = await branch('Jbeil'), q = s.db.apart
    await q.branch.update({ where: { id }, data: { isPaused: true, acceptsDelivery: false } })
    expect(await branch('Jbeil')).toMatchObject({ isOpenNow: false, isPaused: true, nextOpenAt: null, fulfilments: ['PICKUP', 'DINE_IN'] })
    await q.branch.update({ where: { id }, data: { isPaused: false } })
    const day = (n: number) => new Date(new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10))
    await q.businessHourException.createMany({ data: [-1, 0, 1].map((n, i) => ({ id: `00000000-0000-8000-a000-00000000000${i}`, branchId: id, date: day(n), isClosed: true })) })
    const closed = await branch('Jbeil')
    expect(closed.isOpenNow).toBe(false)
    expect(Date.parse(closed.nextOpenAt ?? '')).toBeGreaterThan(Date.now())
    await q.branch.update({ where: { id }, data: { isActive: false } })
    expect((await branches()).map((b) => b.name)).not.toContain('Jbeil')
    expect((await s.call('GET', `/branches/${id}/plan`)).status).toBe(404)
    expect((await s.call('GET', `/branches/${id}/slots`)).status).toBe(404)
  })
  it('times to order for, a week ahead', async () => {
    const { id } = await branch('Beirut'), { items } = await read<{ items: { startsAt: string; endsAt: string; available: boolean }[] }>(`/branches/${id}/slots`)
    expect(items.length).toBeGreaterThan(600)
    expect(Date.parse(items[0]?.startsAt ?? '')).toBeGreaterThanOrEqual(Date.now() + 19 * 60_000)
    expect(items.every((x) => Date.parse(x.endsAt) - Date.parse(x.startsAt) === 900_000)).toBe(true)
  })
  it('an id that is no id, or of nobody', async () => {
    expect((await s.call('GET', '/branches/beirut/plan')).status).toBe(422)
    expect((await s.call('GET', '/branches/00000000-0000-7000-8000-000000000000/plan')).status).toBe(404)
  })
})

describe('the floor plan', () => {
  it('is the one of the screens, with the taken table and without the rooms of staff', async () => {
    const plan = await read<Plan>(`/branches/${(await branch('Beirut')).id}/plan`), screen = viewOf(withBranches(screens(), 0), 'beirut')
    expect(plan.floors).toEqual(JSON.parse(JSON.stringify(guestFloors(screen.plan))))
    expect(plan.tables.map((t) => t.number)).toEqual(screen.tables.map((t) => t.number))
    expect(plan.tables.filter((t) => t.isTaken).map((t) => t.number)).toEqual(['7'])
    const hidden = plan.floors.flatMap((f) => f.spots).filter((x) => x.staffOnly && x.kind !== 'TABLE')
    expect(hidden.length).toBeGreaterThan(0)
    expect(hidden.every((x) => x.kind === 'CLOSED' && !x.name)).toBe(true)
  })
  it('never shows the code of a table, or who sits there', async () => {
    const text = (await s.call('GET', `/branches/${(await branch('Beirut')).id}/plan`)).text
    expect(text).not.toMatch(/habibi-|qrToken|2048|Karim/)
  })
})

it('the look, and nothing is sent again when it is the same', async () => {
  const r = await s.call('GET', '/theme')
  expect(r.json).toMatchObject({ name: 'Habibizza', status: 'PUBLISHED', tokens: { corners: 'round' } })
  expect(r.headers.get('cache-control')).toBe('public, max-age=60')
  expect(await askAgain(`${s.base}/theme`, r.headers.get('etag'))).toEqual([304, ''])
})
