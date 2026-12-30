import { randomBytes } from 'node:crypto'
import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { setting } from '../../business.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { emit } from '../../outbox.ts'
import { clean, orNothing, wrong } from '../../text.ts'
import { me, mustBeIn, oneBranch } from '../access/access.ts'
import { forAllBranches, may } from '../access/access.rules.ts'
import { shownBranch, withHours, type Row } from './branches.ts'
import { dayIn, hoursProblem, planProblem, type Hours } from './branches.rules.ts'
import { polygonProblem } from './zones.rules.ts'

/** Where the QR codes on the tables lead. */
export class TablePage { readonly origin: string; constructor(origin: string) { this.origin = origin } }

type BranchInput = Partial<{ name: string; nameAr: string; phone: string | null; email: string | null; addressLine: string; addressLineAr: string; latitude: number; longitude: number; isPaused: boolean; isActive: boolean; prepMinutes: number; acceptsDelivery: boolean; acceptsPickup: boolean; acceptsDineIn: boolean; approveFirstRound: boolean; deliveryKm: number; deliveryFeeMinor: number; minOrderMinor: number; codLimitMinor: number; acceptTimeoutMin: number }>
type HoursInput = { weekly: Hours[]; exceptions?: { date: string; isClosed: boolean; opensMin?: number; closesMin?: number; reason?: string }[] }
type ZoneInput = { id?: string; name: string; polygon: object; feeMinor: number; minOrderMinor?: number; freeOverMinor?: number; etaMinMinutes: number; etaMaxMinutes: number; priority?: number }
type TableInput = { branchId: string; number: string; seats: number }
type Floor = { id: string; name: string[]; w: number; h: number; spots: { id: string; kind: string; x: number; y: number; w: number; h: number; turn: number; tableId?: string; name?: string[] }[] }
type PlanInput = { version: number; floors: Floor[]; tables: { id: string; number: string; seats: number }[] }

const newToken = () => randomBytes(32).toString('base64url')
const same = (a: string | null, b: string | null) => Boolean(a && b) && a?.toLowerCase() === b?.toLowerCase()

/** One floor to begin with, so that nobody starts with an empty page. */
function starter() {
  const spot = (kind: string, x: number, y: number, w: number, h: number, more = {}) => ({ id: newId(), kind, x, y, w, h, turn: 0, ...more })
  const tables = Array.from({ length: 6 }, (_, i) => ({ id: newId(), number: String(i + 1), seats: 4 }))
  const floor = { id: newId(), name: ['Ground floor', 'الطابق الأرضي'], w: 1200, h: 900, spots: [
    spot('KITCHEN', 0, 0, 420, 240), spot('OVEN', 440, 20, 160, 160), spot('TILL', 780, 0, 140, 80), spot('TOILET', 980, 0, 220, 200), spot('ENTRANCE', 500, 840, 200, 60),
    ...tables.map((t, i) => spot('TABLE', 110 + (i % 4) * 280, 400 + Math.floor(i / 4) * 230, 110, 110, { tableId: t.id, ...(i % 3 === 1 ? { round: true } : {}) })),
  ] }
  return { floors: [floor], tables }
}

const party = {
  sessions: { where: { status: { not: 'CLOSED' } }, orderBy: { openedAt: 'desc' }, take: 1, include: { requests: { where: { status: 'OPEN' }, select: { type: true } }, orders: { where: { status: { notIn: ['REJECTED', 'CANCELLED'] } }, select: { status: true } }, _count: { select: { shares: { where: { status: { not: 'CANCELLED' } } }, carts: { where: { items: { some: {} } } } } } } },
} satisfies Prisma.DiningTableInclude
type TableRow = Prisma.DiningTableGetPayload<{ include: typeof party }>
/** What the waiter should know first. */
function stateOf(s: TableRow['sessions'][number] | undefined) {
  if (!s) return 'FREE'
  if (s.requests.some((r) => r.type !== 'BILL' && r.type !== 'CASH')) return 'NEEDS_HELP'
  if (s.requests.length || s._count.shares) return 'BILL'
  if (!s.orders.length || s._count.carts) return 'ORDERING'
  return s.orders.every((o) => o.status === 'DELIVERED') ? 'EATING' : 'WAITING'
}

/** From today on, as the calendar of the branch says. */
const specialDays = (b: Row, now: Date) => b.hourExceptions.map((x) => ({ ...x, date: x.date.toISOString().slice(0, 10) })).filter((x) => x.date >= dayIn(b.timezone, now)).sort((x, y) => x.date.localeCompare(y.date))
  .map(({ date, isClosed, opensMin, closesMin, reason }) => ({ date, isClosed, ...(opensMin === null ? {} : { opensMin }), ...(closesMin === null ? {} : { closesMin }), ...(reason === null ? {} : { reason }) }))

/** Branches as the staff see and change them: details, hours, tables and the floor plan. */
export class BranchOffice {
  private readonly db: Database
  private readonly tablePage: string
  constructor(db: Database, page: TablePage) { this.db = db; this.tablePage = page.origin }

  private async shown(rows: Row[]) {
    const qr = await setting(this.db, 'payments.whishQrText'), now = new Date(), { access } = me()
    // Whoever takes the money shows this code to the guest.
    return rows.map((b) => ({ branch: shownBranch(b, qr !== '', now), whishQrText: (may(access, 'payments.take', b.id) && qr) || null, isActive: b.isActive, codLimitMinor: Number(b.codLimitMinor), acceptTimeoutMin: b.acceptTimeoutMin, approveFirstRound: b.approveFirstRound, exceptions: specialDays(b, now) }))
  }
  private async one(id: string) {
    const [b] = await this.shown(await this.db.q.branch.findMany({ where: { id }, include: withHours(new Date()) }))
    if (!b) throw new DomainError('NOT_FOUND')
    return b
  }
  /** Changes of one branch wait for each other. */
  private change<T>(id: string, work: (tx: Tx) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      const found = await tx.$queryRaw<unknown[]>`SELECT id FROM branches WHERE id = ${id}::uuid FOR UPDATE`
      if (!found.length) throw new DomainError('NOT_FOUND')
      return work(tx)
    })
  }
  private async tell(what: string, branchId: string, changes: object, entity: [string, string] = ['branch', branchId]) {
    await record(this.db, { action: what, entity: entity[0], entityId: entity[1], branchId, changes: { ...changes } })
    await emit(this.db, { type: what, about: entity[1], data: {}, live: [`branch:${branchId}`] })
  }

  /** Every branch in which this person has something to do. */
  async list() {
    const mine = [...me().access].filter(([p]) => !forAllBranches.includes(p)).map(([, where]) => where), all = mine.some((w) => w === 'everywhere'), ids = mine.flatMap((w) => (w === 'everywhere' ? [] : [...w]))
    return { items: await this.shown(await this.db.q.branch.findMany({ where: all ? {} : { id: { in: ids } }, include: withHours(new Date()), orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })) }
  }
  private async nameIsFree(tx: Tx, name: string, nameAr: string | null, id?: string) {
    const others = await tx.branch.findMany({ where: id ? { id: { not: id } } : {}, select: { name: true, nameAr: true } })
    if (!name || others.some((o) => [o.name, o.nameAr].some((x) => same(x, name) || same(x, nameAr)))) throw wrong('name', name ? 'taken' : 'required')
  }
  /** Hidden until the owner shows it. Phone, place and clock are those of the restaurant until somebody types the right ones. */
  async add({ body }: Input<{ name: string; nameAr: string }>) {
    if (me().access.get('branches.manage') !== 'everywhere') throw new DomainError('FORBIDDEN')
    const { name, nameAr } = clean(body), id = newId(), { floors, tables } = starter()
    if (!nameAr) throw wrong('nameAr', 'required')
    return this.db.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM restaurants FOR UPDATE`
      const home = await tx.restaurant.findFirstOrThrow(), first = await tx.branch.findFirstOrThrow({ orderBy: { createdAt: 'asc' } })
      await this.nameIsFree(tx, name, nameAr)
      await tx.branch.create({ data: { id, restaurantId: home.id, name, nameAr, phone: home.supportPhone, addressLine: name, addressLineAr: nameAr, city: name, latitude: first.latitude, longitude: first.longitude, timezone: first.timezone, tables: { create: tables.map((t) => ({ ...t, qrToken: newToken() })) } } })
      await tx.floorPlan.create({ data: { branchId: id, floors, updatedByUserId: me().userId } })
      await this.tell('branch.added', id, { branch: name })
      return this.one(id)
    })
  }
  async edit({ params, body }: Input<BranchInput>) {
    const id = params['id'] ?? '', b = clean(body)
    mustBeIn('branches.manage', id)
    // A branch without its own number has an empty one: the website leaves it out.
    if (b.phone === null) b.phone = ''
    for (const k of ['name', 'addressLine'] as const) if (b[k] === '') throw wrong(k, 'required')
    return this.db.transaction(async (tx) => {
      // The restaurant first, as the database does when a branch is hidden: two people cannot hide the last two.
      await tx.$queryRaw`SELECT id FROM restaurants FOR UPDATE`
      const old = await tx.branch.findUnique({ where: { id } })
      if (!old) throw new DomainError('NOT_FOUND')
      if (b.name !== undefined || b.nameAr !== undefined) await this.nameIsFree(tx, b.name ?? old.name, b.nameAr ?? old.nameAr, id)
      if (b.isActive === false && old.isActive && !(await tx.branch.count({ where: { isActive: true, id: { not: id } } }))) throw wrong('isActive', 'lastBranch')
      await tx.branch.update({ where: { id }, data: { ...b, phone: b.phone ?? undefined, nameAr: orNothing(b.nameAr), addressLineAr: orNothing(b.addressLineAr) } })
      const plain = (v: unknown) => (typeof v === 'boolean' || v === null || v === undefined ? v ?? null : typeof v === 'object' || typeof v === 'bigint' ? Number(v) : v) as string | number | boolean | null
      const changed = Object.entries(b).map(([k, to]) => [k, { from: plain(old[k as keyof typeof old]), to }] as const).filter(([, c]) => c.from !== c.to)
      await this.tell('branch.changed', id, Object.fromEntries(changed))
      return this.one(id)
    })
  }
  /** `exceptions` left out: the special days stay. The ones before today always do: last night may still be open. */
  async hours({ params, body }: Input<HoursInput>) {
    const id = params['id'] ?? '', { weekly, exceptions } = clean(body), problem = hoursProblem(weekly)
    mustBeIn('branches.manage', id)
    if (problem) throw wrong('weekly', problem)
    if (exceptions && new Set(exceptions.map((e) => e.date)).size < exceptions.length) throw wrong('exceptions', 'dateTwice')
    if (exceptions?.some((e) => !e.isClosed && (e.opensMin === undefined || e.closesMin === undefined || e.opensMin < 0 || e.opensMin > 1439 || hoursProblem([{ dayOfWeek: 0, opensMin: e.opensMin, closesMin: e.closesMin }])))) throw wrong('exceptions', 'length')
    return this.change(id, async (tx) => {
      await tx.businessHour.deleteMany({ where: { branchId: id } })
      await tx.businessHour.createMany({ data: weekly.map((h) => ({ ...h, id: newId(), branchId: id })) })
      if (exceptions) {
        const { timezone } = await tx.branch.findUniqueOrThrow({ where: { id }, select: { timezone: true } })
        await tx.businessHourException.deleteMany({ where: { branchId: id, OR: [{ date: { gte: new Date(dayIn(timezone, new Date())) } }, { date: { in: exceptions.map((e) => new Date(e.date)) } }] } })
        await tx.businessHourException.createMany({ data: exceptions.map((e) => ({ id: newId(), branchId: id, date: new Date(e.date), isClosed: e.isClosed, opensMin: e.isClosed ? null : e.opensMin ?? null, closesMin: e.isClosed ? null : e.closesMin ?? null, reason: orNothing(e.reason) ?? null })) })
      }
      await this.tell('branch.hours', id, { weekly, ...(exceptions ? { exceptions: exceptions.map(({ date, isClosed }) => ({ date, isClosed })) } : {}) })
      return (await this.one(id)).branch
    })
  }
  async readZones({ params }: Input) {
    const id = params['id'] ?? ''
    mustBeIn('branches.manage', id)
    if (!(await this.db.q.branch.count({ where: { id } }))) throw new DomainError('NOT_FOUND')
    const rows = await this.db.q.deliveryZone.findMany({ where: { branchId: id }, orderBy: [{ priority: 'desc' }, { id: 'asc' }] })
    return { items: rows.map((z) => ({ id: z.id, name: z.name, polygon: z.polygon, feeMinor: Number(z.feeMinor), minOrderMinor: Number(z.minOrderMinor), ...(z.freeOverMinor === null ? {} : { freeOverMinor: Number(z.freeOverMinor) }), etaMinMinutes: z.etaMinMinutes, etaMaxMinutes: z.etaMaxMinutes, priority: z.priority })) }
  }
  /** All areas at once: one that is left out is gone. Without any, the branch delivers in a circle. */
  async zones({ params, body }: Input<{ items: ZoneInput[] }>) {
    const id = params['id'] ?? '', items = clean(body.items, 'items')
    mustBeIn('branches.manage', id)
    for (const [i, z] of items.entries()) {
      const problem = polygonProblem(z.polygon)
      if (!z.name) throw wrong(`items.${i}.name`, 'required')
      if (problem) throw wrong(`items.${i}.polygon`, problem)
      if (z.etaMinMinutes < 1 || z.etaMaxMinutes < z.etaMinMinutes || z.etaMaxMinutes > 600) throw wrong(`items.${i}.etaMaxMinutes`, 'range')
      if (Math.abs(z.priority ?? 0) > 1_000) throw wrong(`items.${i}.priority`, 'range')
    }
    return this.change(id, async (tx) => {
      const old = new Set((await tx.deliveryZone.findMany({ where: { branchId: id }, select: { id: true } })).map((z) => z.id)), given = items.flatMap((z) => z.id ?? [])
      if (new Set(given).size < given.length || given.some((x) => !old.has(x))) throw wrong('items', 'unknownId')
      await tx.deliveryZone.deleteMany({ where: { branchId: id } })
      await tx.deliveryZone.createMany({ data: items.map((z) => ({ ...z, id: z.id ?? newId(), branchId: id, polygon: z.polygon as Prisma.InputJsonObject })) })
      await this.tell('branch.zones', id, { zones: items.map((z) => z.name) })
      return (await this.one(id)).branch
    })
  }

  private async tablesOf(where: Prisma.DiningTableWhereInput) {
    const rows = await this.db.q.diningTable.findMany({ where: { ...where, isActive: true }, include: { ...party, branch: { select: { floorPlan: { select: { floors: true } } } } } })
    return rows.map((t) => {
      const floor = ((t.branch.floorPlan?.floors ?? []) as unknown as Floor[]).find((f) => f.spots.some((s) => s.tableId === t.id))
      return { id: t.id, number: t.number, area: floor?.name[0] ?? null, seats: t.seats, qrUrl: `${this.tablePage}/t/${t.qrToken}`, state: stateOf(t.sessions[0]), sessionId: t.sessions[0]?.id ?? null }
    }).sort((x, y) => x.number.localeCompare(y.number, 'en', { numeric: true }))
  }
  async tables({ query }: Input) { return { items: await this.tablesOf({ branchId: oneBranch('tables.read', query['branchId'] as string | undefined) }) } }
  /** Whoever has the plan open must load it again: with the old one, saving would take a new table away. */
  private async saveTable(tx: Tx, id: string, { branchId, number, seats }: TableInput, isNew: boolean) {
    if (!number) throw wrong('number', 'required')
    if (await tx.diningTable.count({ where: { branchId, number, isActive: true, id: { not: id } } })) throw wrong('number', 'taken')
    if (isNew) await tx.diningTable.create({ data: { id, branchId, number, seats, qrToken: newToken() } })
    else await tx.diningTable.update({ where: { id }, data: { number, seats } })
    await tx.floorPlan.updateMany({ where: { branchId }, data: { version: { increment: 1 } } })
    await this.tell(isNew ? 'table.added' : 'table.changed', branchId, { number, seats }, ['table', id])
    const [t] = await this.tablesOf({ id })
    return t
  }
  async addTable({ body }: Input<TableInput>) {
    const b = clean(body), id = newId()
    mustBeIn('tables.manage', b.branchId)
    return this.change(b.branchId, (tx) => this.saveTable(tx, id, b, true))
  }
  private async tableIn(id: string) {
    const t = await this.db.q.diningTable.findFirst({ where: { id, isActive: true }, select: { branchId: true, number: true } })
    if (!t) throw new DomainError('NOT_FOUND')
    mustBeIn('tables.manage', t.branchId)
    return t
  }
  async editTable({ params, body }: Input<TableInput>) {
    const b = clean(body), id = params['id'] ?? '', t = await this.tableIn(id)
    if (t.branchId !== b.branchId) throw wrong('branchId', 'other')
    return this.change(b.branchId, async (tx) => { await this.tableIn(id); return this.saveTable(tx, id, b, false) })
  }
  /** The old print on the table leads nowhere from now on. */
  async newQr({ params }: Input) {
    const id = params['id'] ?? '', { branchId, number } = await this.tableIn(id)
    return this.change(branchId, async (tx) => {
      await tx.diningTable.update({ where: { id }, data: { qrToken: newToken() } })
      await this.tell('table.code_replaced', branchId, { number }, ['table', id])
      const [t] = await this.tablesOf({ id })
      return t
    })
  }

  async plan({ params }: Input) {
    const id = params['id'] ?? ''
    mustBeIn('tables.read', id)
    const p = await this.db.q.floorPlan.findUnique({ where: { branchId: id } })
    // A branch without a plan: whoever draws the first one starts from version 0.
    if (!p && !(await this.db.q.branch.count({ where: { id } }))) throw new DomainError('NOT_FOUND')
    return { version: p?.version ?? 0, floors: p?.floors ?? [] }
  }
  async savePlan({ params, body }: Input<PlanInput>) {
    const branchId = params['id'] ?? '', { version, floors, tables } = clean(body)
    mustBeIn('tables.manage', branchId)
    const problem = planProblem(floors, tables)
    if (problem) throw wrong(problem === 'number' ? 'tables' : 'floors', problem)
    return this.change(branchId, async (tx) => {
      const now = (await tx.floorPlan.findUnique({ where: { branchId }, select: { version: true } }))?.version ?? 0
      if (now !== version) throw new DomainError('VERSION_CONFLICT', { version: now })
      const known = await tx.diningTable.findMany({ where: { OR: [{ branchId }, { id: { in: tables.map((t) => t.id) } }] }, include: { _count: { select: { sessions: true } }, sessions: { where: { status: { not: 'CLOSED' } }, select: { id: true } } } }), old = new Map(known.map((t) => [t.id, t]))
      if (tables.some((t) => (old.get(t.id)?.branchId ?? branchId) !== branchId)) throw wrong('tables', 'place')
      const gone = known.filter((t) => t.isActive && !tables.some((x) => x.id === t.id)), busy = gone.find((t) => t.sessions.length)
      if (busy) throw new DomainError('TABLE_OCCUPIED', { table: busy.number })
      // The database looks at the plan while it is saved, so the tables come first. All of them step aside, so that two can swap their numbers.
      await tx.diningTable.deleteMany({ where: { id: { in: gone.filter((t) => !t._count.sessions).map((t) => t.id) } } })
      await tx.diningTable.updateMany({ where: { branchId }, data: { isActive: false } })
      for (const { id, number, seats } of tables) {
        const t = old.get(id)
        if (!t) await tx.diningTable.create({ data: { id, branchId, number, seats, qrToken: newToken() } })
        // One that was taken away and comes back gets a new code.
        else await tx.diningTable.update({ where: { id }, data: { number, seats, isActive: true, ...(t.isActive ? {} : { qrToken: newToken() }) } })
      }
      const data = { version: version + 1, floors, updatedByUserId: me().userId }
      await tx.floorPlan.upsert({ where: { branchId }, create: { ...data, branchId }, update: data })
      await this.tell('plan.changed', branchId, { floors: floors.length, tables: tables.length, takenAway: gone.map((t) => t.number) })
      return { version: data.version, floors }
    })
  }

  /** What one unit of the menu's money is worth in cash of the second currency, from now on. Old payments keep theirs. */
  async rate({ body: { fromCurrency, toCurrency, rate } }: Input<{ fromCurrency: string; toCurrency: string; rate: string }>) {
    const home = await this.db.q.restaurant.findFirstOrThrow({ select: { currency: true, cashCurrency: true } })
    if (fromCurrency !== home.currency || toCurrency !== home.cashCurrency) throw wrong('toCurrency', 'unknown')
    if (!/[1-9]/.test(rate) || Number(rate) >= 1e12) throw wrong('rate', 'size')
    return this.db.transaction(async (tx) => {
      const r = await tx.exchangeRate.create({ data: { id: newId(), fromCurrency, toCurrency, rate, effectiveFrom: new Date(), setByUserId: me().userId } })
      await record(this.db, { action: 'rate.changed', entity: 'exchange_rate', entityId: r.id, changes: { fromCurrency, toCurrency, rate } })
      return { id: r.id, fromCurrency, toCurrency, rate: r.rate.toFixed(), effectiveFrom: r.effectiveFrom }
    })
  }
}
Inject(Database)(BranchOffice, undefined, 0)
Inject(TablePage)(BranchOffice, undefined, 1)
Controller()(BranchOffice)
route(BranchOffice, 'list', 'GET /staff/branches')
route(BranchOffice, 'add', 'POST /staff/branches')
route(BranchOffice, 'edit', 'PUT /staff/branches/{id}')
route(BranchOffice, 'hours', 'PUT /staff/branches/{id}/hours')
route(BranchOffice, 'readZones', 'GET /staff/branches/{id}/zones')
route(BranchOffice, 'zones', 'PUT /staff/branches/{id}/zones')
route(BranchOffice, 'plan', 'GET /staff/branches/{id}/plan')
route(BranchOffice, 'savePlan', 'PUT /staff/branches/{id}/plan')
route(BranchOffice, 'tables', 'GET /staff/tables')
route(BranchOffice, 'addTable', 'POST /staff/tables')
route(BranchOffice, 'editTable', 'PATCH /staff/tables/{id}')
route(BranchOffice, 'newQr', 'POST /staff/tables/{id}/qr')
route(BranchOffice, 'rate', 'POST /staff/exchange-rates')
