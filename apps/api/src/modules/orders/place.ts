import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import type { FulfilmentType, PaymentMethod } from '../../generated/prisma/enums.ts'
import { context, route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Strict } from '../../limits.ts'
import { clean, wrong } from '../../text.ts'
import { me, mustBeIn, whose } from '../access/access.ts'
import { may } from '../access/access.rules.ts'
import { checkAddress, type AddressInput } from '../addresses/addresses.ts'
import { KeyRing, newToken, readTicket, sha256 } from '../auth/secrets.ts'
import { feeOf } from '../branches/zones.rules.ts'
import { factsOf as branchFacts, withHours, withZones } from '../branches/branches.ts'
import { isOpen, nextOpening, slots } from '../branches/branches.rules.ts'
import { alive, Baskets, type ItemInput, type Line } from '../cart/baskets.ts'
import { Payments } from '../payments/payments.ts'
import { checkWay, isCash } from '../payments/ways.ts'
import { Promotions } from '../promotions/promotions.ts'
import { changed, lockParty, mustBeOpen } from '../tables/party.ts'
import { termsToSave } from './adjust.rules.ts'
import { moveOrder, tell } from './move.ts'
import { takeStock } from './stock.ts'
import { parts, shown, shownToStaff } from './view.ts'

type Contact = { name?: string; phone?: string; email?: string }
type OrderInput = { cartVersion: number; expectedTotalMinor: number; paymentMethod: PaymentMethod; addressId?: string; address?: AddressInput; deliveryNote?: string; scheduledFor?: string; contact: Contact; guestTicket?: string }
type StaffInput = { branchId: string; fulfilment: FulfilmentType; tableSessionId?: string; items: (ItemInput & { guestId?: string })[]; contact?: Contact; address?: AddressInput; paymentMethod?: PaymentMethod }
type Address = ReturnType<typeof checkAddress>
type Placed = {
  lines: readonly Line[]; sums: Awaited<ReturnType<Baskets['sum']>>; branch: Awaited<ReturnType<Baskets['priced']>>['branch']; fulfilment: FulfilmentType; method: PaymentMethod | null
  address: Address | null; contact: { name: string | null; phone: string | null; email: string | null }; scheduledFor?: Date | undefined; /** A round of a party that a waiter has seen. */ approved?: boolean; more: Partial<Prisma.OrderUncheckedCreateInput>
}

const MINUTE = 60_000
const contactOf = (c: Contact) => {
  const name = clean(c.name, 'contact.name') || null, phone = c.phone?.replace(/[\s()-]/g, '') || null
  if (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) throw wrong('contact.phone', 'phone')
  return { name, phone, email: c.email?.trim().toLowerCase() || null }
}
const placeOf = (a: Address | null) => (a ? { latitude: a.latitude, longitude: a.longitude } : undefined)

/** Makes orders: from the basket of a guest, and typed by the staff. Prices come only from the basket module (BR-01). */
export class Placing {
  private readonly db: Database
  private readonly baskets: Baskets
  private readonly promotions: Promotions
  private readonly payments: Payments
  private readonly ring: KeyRing
  constructor(db: Database, baskets: Baskets, promotions: Promotions, payments: Payments, ring: KeyRing) { this.db = db; this.baskets = baskets; this.promotions = promotions; this.payments = payments; this.ring = ring }

  order({ body }: Input<OrderInput>) {
    const who = whose(), userId = 'userId' in who ? who.userId : null, contact = contactOf(body.contact)
    if (!contact.name) throw wrong('contact.name', 'required')
    if (!contact.phone) throw wrong('contact.phone', 'required')
    // BR-34. A guest shows that somebody reads the messages about this order.
    if (!userId) contact.email = this.confirmed(body.guestTicket)
    return this.db.transaction(async (tx) => {
      const found = await tx.cart.findFirst({ where: { AND: [alive(), { tableSessionId: null, ...(userId ? { userId } : { id: context()?.guestCartId ?? '', userId: null }) }] }, select: { id: true, fulfilment: true } })
      if (!found) throw new DomainError('CART_EMPTY')
      const address = found.fulfilment === 'DELIVERY' ? await this.address(tx, body, userId) : null, basket = await this.baskets.forOrder(found.id, body.cartVersion, placeOf(address)), { cart, branch, lines, quote } = basket
      const scheduledFor = await this.when(branch.id, cart.fulfilment, body.scheduledFor)
      if (quote.totalMinor !== BigInt(body.expectedTotalMinor)) throw new DomainError('PRICE_CHANGED', { totalMinor: Number(quote.totalMinor), cart: await this.baskets.shown(cart.id) })
      const token = userId ? undefined : newToken(), code = cart.coupon && quote.offers.includes(cart.coupon.promotionId) ? cart.coupon : undefined
      const { id, payment } = await this.save(tx, {
        lines, sums: basket, branch, fulfilment: cart.fulfilment, method: body.paymentMethod, address, contact, scheduledFor,
        more: { userId, cartId: cart.id, source: 'APP', deliveryNote: address ? clean(body.deliveryNote, 'deliveryNote') || null : null, trackingTokenHash: token ? sha256(token) : null, promotionId: code?.promotionId ?? quote.offers[0] ?? null, couponCode: code?.code ?? null },
      })
      if (code) {
        const { quote: without } = await this.baskets.sum(lines, { branch, fulfilment: cart.fulfilment, tipMinor: cart.tipMinor, to: placeOf(address) })
        await this.promotions.redeem({ couponId: code.id, orderId: id, userId, phone: contact.phone ?? '', discountMinor: without.totalMinor - quote.totalMinor })
      }
      await tx.cart.update({ where: { id: cart.id }, data: { status: 'CONVERTED' } })
      return { order: shown(await tx.order.findUniqueOrThrow({ where: { id }, include: parts }), this.ring.keys), ...(payment ? { payment } : {}), ...(token ? { trackingToken: token } : {}) }
    })
  }
  private confirmed(ticket: string | undefined) {
    if (!ticket) throw wrong('guestTicket', 'required')
    const t = readTicket<{ email: string }>(this.ring.keys, 'contact', ticket)
    if (t === 'late') throw new DomainError('CODE_EXPIRED')
    if (!t) throw new DomainError('CODE_INVALID')
    return t.email
  }
  private async address(tx: Tx, { addressId, address }: OrderInput, userId: string | null): Promise<Address> {
    if (address) return checkAddress(address)
    const a = addressId && userId ? await tx.address.findFirst({ where: { id: addressId, userId, deletedAt: null } }) : null
    if (!a) throw wrong(addressId ? 'addressId' : 'address', addressId ? 'unknown' : 'required')
    return { label: a.label, line1: a.line1, line2: a.line2, area: a.area, city: a.city, countryCode: a.countryCode, latitude: Number(a.latitude), longitude: Number(a.longitude), instructions: a.instructions }
  }
  /** Open now, or a time that the branch offers. */
  private async when(branchId: string, fulfilment: FulfilmentType, asked: string | undefined) {
    const now = new Date(), b = await this.db.q.branch.findUniqueOrThrow({ where: { id: branchId }, include: withHours(now) }), facts = branchFacts(b)
    if (!{ DELIVERY: b.acceptsDelivery, PICKUP: b.acceptsPickup, DINE_IN: b.acceptsDineIn }[fulfilment]) throw wrong('fulfilment', 'notHere')
    if (!asked) {
      if (!isOpen(facts, now)) throw new DomainError('BRANCH_CLOSED', { opensAt: nextOpening(facts, now)?.toISOString() ?? null })
      return undefined
    }
    const at = new Date(asked)
    if (!slots(facts, b.prepMinutes, now).some((s) => s.startsAt.getTime() === at.getTime())) throw wrong('scheduledFor', 'notOffered')
    return at
  }

  /** Typed at the till, on the phone or at a table. The food is there or not, but a closed door does not stop the staff. */
  byStaff({ body }: Input<StaffInput>) {
    const { userId, access } = me(), { branchId, fulfilment } = body, contact = contactOf(body.contact ?? {}), table = fulfilment === 'DINE_IN'
    mustBeIn('orders.create', branchId)
    if (table !== (body.tableSessionId !== undefined)) throw wrong('tableSessionId', table ? 'required' : 'fulfilment')
    if (table && body.paymentMethod) throw wrong('paymentMethod', 'fulfilment')
    if (fulfilment === 'DELIVERY') { if (!contact.name) throw wrong('contact.name', 'required'); if (!contact.phone) throw wrong('contact.phone', 'required'); if (!body.address) throw wrong('address', 'required') }
    const address = fulfilment === 'DELIVERY' && body.address ? checkAddress(body.address) : null
    return this.db.transaction(async (tx) => {
      const branch = await tx.branch.findUniqueOrThrow({ where: { id: branchId }, include: { ...withZones, restaurant: true } }), party = body.tableSessionId ? await this.party(tx, body.tableSessionId, branchId) : undefined
      const wanted = body.items.map(({ guestId, ...i }, n) => {
        const guest = party?.guests.find((g) => g.id === guestId)
        if (guestId && !guest) throw wrong(`items.${n}.guestId`, 'unknown')
        return { ...i, note: clean(i.note, `items.${n}.note`) || undefined, tableGuestId: guest?.id ?? null, guestName: guest?.displayName ?? null }
      })
      const lines = await this.baskets.lines(branchId, wanted), gone = lines.filter((l) => !l.isAvailable)
      if (gone.length) throw new DomainError('ITEM_UNAVAILABLE', { items: gone.map((l) => ({ guestId: l.tableGuestId, missing: l.missing })) })
      const sums = await this.baskets.sum(lines, { branch, fulfilment, to: placeOf(address) })
      if (fulfilment === 'DELIVERY' && !sums.delivery) throw new DomainError('OUT_OF_ZONE')
      const { id } = await this.save(tx, {
        lines, sums, branch, fulfilment, method: table ? null : body.paymentMethod ?? (address ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP'), address, contact,
        more: { takenByUserId: userId, source: table ? 'WAITER' : 'CASHIER', promotionId: sums.quote.offers[0] ?? null, ...(party ? { tableSessionId: party.id, roundNumber: party.round } : {}) },
      })
      if (party) await changed(this.db, party.id)
      const [o] = await shownToStaff(this.db, [await tx.order.findUniqueOrThrow({ where: { id }, include: parts })], (b) => may(access, 'customers.read', b))
      return o
    })
  }
  /** BR-42. Everything in the shared basket goes to the kitchen as one order, with the name of each guest on their dishes. */
  round(sessionId: string, cartVersion: number) {
    return this.db.transaction(async (tx) => {
      const party = await this.party(tx, sessionId), cart = await tx.cart.findFirstOrThrow({ where: { tableSessionId: sessionId, status: 'ACTIVE' }, select: { id: true } })
      const basket = await this.baskets.forOrder(cart.id, cartVersion), { branch, lines, quote } = basket
      await this.when(branch.id, 'DINE_IN', undefined)
      const { id } = await this.save(tx, { lines, sums: basket, branch, fulfilment: 'DINE_IN', method: null, address: null, contact: contactOf({}), approved: party.approved || !branch.approveFirstRound, more: { cartId: cart.id, source: 'QR_TABLE', tableSessionId: sessionId, roundNumber: party.round, promotionId: quote.offers[0] ?? null } })
      await tx.cart.update({ where: { id: cart.id }, data: { status: 'CONVERTED' } })
      // The numbers go on, so that a phone with the old basket still notices that it is old.
      await tx.cart.create({ data: { id: newId(), tableSessionId: sessionId, branchId: branch.id, fulfilment: 'DINE_IN', version: cartVersion + 1 } })
      await changed(this.db, sessionId)
      return shown(await tx.order.findUniqueOrThrow({ where: { id }, include: parts }))
    })
  }
  /** The people at a table, held until the round is saved, so that rounds get one number each. Who orders again after asking for the bill is not done yet. */
  private async party(tx: Tx, id: string, branchId?: string) {
    const s = await lockParty(tx, id)
    if (branchId && s.table.branchId !== branchId) throw new DomainError('NOT_FOUND')
    mustBeOpen(s)
    // A round typed by the staff also approves the party (BR-41).
    const approves = branchId !== undefined && !s.approvedAt
    await tx.tableSession.update({ where: { id }, data: { status: 'OPEN', ...(approves ? { approvedAt: new Date() } : {}) } })
    if (approves) for (const o of await tx.order.findMany({ where: { tableSessionId: id, status: 'PENDING' }, orderBy: { roundNumber: 'asc' }, select: { id: true } })) await moveOrder(this.db, o.id, 'CONFIRMED', { type: 'SYSTEM' })
    const { _max: { roundNumber } } = await tx.order.aggregate({ where: { tableSessionId: id }, _max: { roundNumber: true } })
    return { id, guests: s.guests, approved: s.approvedAt !== null || approves, round: (roundNumber ?? 0) + 1 }
  }

  /** The order with its lines, stock, delivery and payment: all of it, or nothing. */
  private async save(tx: Tx, { lines, sums: { quote: { offers, ...sums }, delivery }, branch, fulfilment, method, address, contact, scheduledFor, approved = false, more }: Placed) {
    const id = newId(), now = Date.now(), { restaurant } = branch
    if (method) await checkWay(this.db, method, { fulfilment, totalMinor: sums.totalMinor, contactPhone: contact.phone }, branch)
    await takeStock(this.db, branch.id, lines)
    const ready = scheduledFor ?? new Date(now + branch.prepMinutes * MINUTE), stations = new Map((await tx.product.findMany({ where: { id: { in: lines.map((l) => l.productId) }, station: { branchId: branch.id } }, select: { id: true, stationId: true } })).map((p) => [p.id, p.stationId]))
    const used = offers.length ? await tx.promotion.findMany({ where: { id: { in: offers } } }) : [], isCode = (p: { id: string }) => more.couponCode != null && p.id === more.promotionId
    const priceTerms = termsToSave({ taxBps: restaurant.taxRateBps, pricesIncludeTax: restaurant.pricesIncludeTax, serviceChargeBps: restaurant.serviceChargeBps, deliveryFeeMinor: feeOf(delivery, sums.subtotalMinor), code: used.find(isCode), automatic: used.filter((p) => !isCode(p)) })
    await tx.order.create({ data: {
      id, priceTerms, branchId: branch.id, fulfilment, currency: restaurant.currency, currencyExponent: restaurant.currencyExponent, ...sums, paymentMethod: method, contactName: contact.name, contactPhone: contact.phone, contactEmail: contact.email, ...(address ? { deliveryAddress: address } : {}),
      scheduledFor: scheduledFor ?? null, estimatedReadyAt: ready, estimatedDeliveryAt: delivery ? new Date(ready.getTime() + Math.max(0, delivery.etaMaxMinutes - branch.prepMinutes) * MINUTE) : null, ...more,
      history: { create: { id: newId(), toStatus: 'PENDING', actorType: more.takenByUserId ? 'STAFF' : 'CUSTOMER', actorUserId: more.takenByUserId ?? null } },
      ...(address ? { delivery: { create: { id: newId() } } } : {}),
      items: { create: lines.map((l, position) => ({
        id: newId(), position, productId: l.productId, variantId: l.variantId, productName: l.productName, productNameAr: l.productNameAr, variantName: l.variantName, variantNameAr: l.variantNameAr, otherHalfProductId: l.otherHalfProductId, otherHalfProductName: l.otherHalfProductName, otherHalfProductNameAr: l.otherHalfProductNameAr,
        removedNames: l.removedNames, removedNamesAr: l.removedNamesAr, allergens: l.allergens, isHalal: l.isHalal, containsHaram: l.containsHaram, imageKey: l.imageKey, basePriceMinor: l.basePriceMinor, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity, lineTotalMinor: l.lineTotalMinor, note: l.note,
        tableGuestId: l.tableGuestId, guestName: l.guestName, stationId: stations.get(l.productId) ?? null, customizations: { create: l.choices.map((c) => ({ id: newId(), ...c })) },
      })) },
    } })
    await record(this.db, { action: 'order.placed', entity: 'order', entityId: id, branchId: branch.id, changes: { fulfilment, totalMinor: String(sums.totalMinor), method } })
    // Nothing to pay: a code can make an order free.
    const payment = method && sums.totalMinor > 0n ? await this.payments.start({ orderId: id }, method, sums.totalMinor, restaurant.currency) : undefined
    // Typed by staff: the kitchen starts, unless the money has to come first. Then the payment does this step.
    if (approved || (more.takenByUserId && (!method || isCash(method) || !payment))) await moveOrder(this.db, id, 'CONFIRMED', { type: 'SYSTEM' })
    else await tell(this.db, id)
    return { id, payment }
  }
}

for (const [i, part] of [Database, Baskets, Promotions, Payments, KeyRing].entries()) Inject(part)(Placing, undefined, i)
Controller()(Placing)
route(Placing, 'order', 'POST /orders', Strict(10))
route(Placing, 'byStaff', 'POST /staff/orders')
