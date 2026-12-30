import { Controller, Inject } from '@nestjs/common'
import { setting } from '../../business.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { isOpen, nextOpening, slots, type BranchFacts, type Place } from './branches.rules.ts'
import { whoDelivers, type Reach } from './zones.rules.ts'

/** With its hours, and the special days that can still matter. */
export const withHours = (now: Date) => ({ hours: { orderBy: [{ dayOfWeek: 'asc' }, { opensMin: 'asc' }] }, hourExceptions: { where: { date: { gte: new Date(now.getTime() - 3 * 86_400_000) } } } }) satisfies Prisma.BranchInclude
export type Row = Prisma.BranchGetPayload<{ include: ReturnType<typeof withHours> }>
export const factsOf = (b: Row): BranchFacts => ({
  id: b.id, isActive: b.isActive, isPaused: b.isPaused, acceptsDelivery: b.acceptsDelivery, deliveryKm: Number(b.deliveryKm), latitude: Number(b.latitude), longitude: Number(b.longitude), timezone: b.timezone,
  hours: b.hours, specialDays: b.hourExceptions.map((x) => ({ ...x, date: x.date.toISOString().slice(0, 10) })),
})
/** What decides where it delivers. */
export const withZones = { zones: { where: { isActive: true } } } satisfies Prisma.BranchInclude
export const reachOf = (b: Prisma.BranchGetPayload<{ include: typeof withZones }>): Reach => ({ ...b, deliveryKm: Number(b.deliveryKm), latitude: Number(b.latitude), longitude: Number(b.longitude) })
/** A branch in the words of openapi.yaml. An own QR code without a text leads nowhere, so that way to pay is off. */
export function shownBranch(b: Row, ownQr: boolean, now: Date) {
  const facts = factsOf(b)
  return {
    id: b.id, name: b.name, nameAr: b.nameAr, phone: b.phone, email: b.email, addressLine: b.addressLine, addressLineAr: b.addressLineAr, latitude: facts.latitude, longitude: facts.longitude,
    isOpenNow: isOpen(facts, now), isPaused: b.isPaused, nextOpenAt: nextOpening(facts, now), hours: b.hours.map(({ dayOfWeek, opensMin, closesMin }) => ({ dayOfWeek, opensMin, closesMin })),
    fulfilments: [b.acceptsDelivery && 'DELIVERY', b.acceptsPickup && 'PICKUP', b.acceptsDineIn && 'DINE_IN'].filter(Boolean),
    prepMinutes: b.prepMinutes, deliveryKm: facts.deliveryKm, deliveryFeeMinor: Number(b.deliveryFeeMinor), minOrderMinor: Number(b.minOrderMinor), codLimitMinor: Number(b.codLimitMinor),
    paymentMethods: ['WHISH', ownQr && 'WHISH_QR', b.acceptsDelivery && 'CASH_ON_DELIVERY', b.acceptsPickup && 'CASH_ON_PICKUP', b.acceptsDineIn && 'CASH_AT_TABLE'].filter(Boolean),
  }
}

type Spot = { kind: string; staffOnly?: boolean; name?: unknown; tone?: unknown }
type Floor = { spots: Spot[] }
/** Rooms for staff keep their shape, so that the plan stays right, but guests do not hear what they are. */
const forGuests = (floors: Floor[]) => floors.map((f) => ({ ...f, spots: f.spots.map(({ name, tone, ...s }) => s.staffOnly && s.kind !== 'TABLE' ? { ...s, kind: 'CLOSED' } : { ...s, ...(name ? { name } : {}), ...(tone ? { tone } : {}) }) }))

/** What guests read about the restaurant and its branches. A hidden branch does not exist for them. */
export class Branches {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  async restaurant() {
    const { taxRateBps, pricesIncludeTax, name, nameAr, currency, currencyExponent, cashCurrency, supportPhone, supportEmail, termsUrl, privacyUrl } = await this.db.q.restaurant.findFirstOrThrow()
    const rate = cashCurrency ? await this.db.q.exchangeRate.findFirst({ where: { fromCurrency: currency, toCurrency: cashCurrency, effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: 'desc' } }) : null
    return { payAtTable: await setting(this.db, 'tables.payAt'), taxPercent: taxRateBps / 100, pricesIncludeTax, exchangeRate: rate && { fromCurrency: rate.fromCurrency, toCurrency: rate.toCurrency, rate: rate.rate.toFixed() }, name, nameAr, currency, currencyExponent, cashCurrency, supportPhone, supportEmail, termsUrl, privacyUrl }
  }
  async list() {
    const now = new Date(), [rows, ownQr] = await Promise.all([this.db.q.branch.findMany({ where: { isActive: true }, include: withHours(now), orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }), setting(this.db, 'payments.whishQrText')])
    return { items: rows.map((b) => shownBranch(b, Boolean(ownQr), now)) }
  }
  async slots({ params }: Input) {
    const now = new Date(), b = await this.db.q.branch.findFirst({ where: { id: params['id'] ?? '', isActive: true }, include: withHours(now) })
    if (!b) throw new DomainError('NOT_FOUND')
    return { items: slots(factsOf(b), b.prepMinutes, now).map((s) => ({ ...s, available: true })) }
  }
  /** The nearest branch that goes there. Whether it is open now is on the branch itself. */
  async delivery({ body }: Input<Place>) {
    const found = whoDelivers((await this.db.q.branch.findMany({ where: { isActive: true, acceptsDelivery: true }, include: withZones })).map(reachOf), body)
    if (!found) throw new DomainError('OUT_OF_ZONE')
    const { branch, delivery: d } = found
    return { branchId: branch.id, feeMinor: Number(d.feeMinor), minOrderMinor: Number(d.minOrderMinor), etaMinMinutes: d.etaMinMinutes, etaMaxMinutes: d.etaMaxMinutes }
  }
  async plan({ params }: Input) {
    const b = await this.db.q.branch.findFirst({ where: { id: params['id'] ?? '', isActive: true }, select: { floorPlan: true, tables: { where: { isActive: true }, select: { id: true, number: true, seats: true, _count: { select: { sessions: { where: { status: { not: 'CLOSED' } } } } } } } } })
    if (!b) throw new DomainError('NOT_FOUND')
    return {
      floors: forGuests((b.floorPlan?.floors ?? []) as unknown as Floor[]),
      tables: b.tables.map(({ _count, ...t }) => ({ ...t, isTaken: _count.sessions > 0 })).sort((x, y) => x.number.localeCompare(y.number, 'en', { numeric: true })),
    }
  }
}
Inject(Database)(Branches, undefined, 0)
Controller()(Branches)
route(Branches, 'restaurant', 'GET /restaurant')
route(Branches, 'list', 'GET /branches')
route(Branches, 'slots', 'GET /branches/{id}/slots')
route(Branches, 'plan', 'GET /branches/{id}/plan')
route(Branches, 'delivery', 'POST /delivery/quote')
