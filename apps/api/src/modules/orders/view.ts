import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { hmac, type Keys } from '../auth/secrets.ts'
import { isPaid } from '../payments/payments.rules.ts'
import { shown as payment } from '../payments/payments.ts'
import { dueOf, taxInside } from './adjust.rules.ts'
import { factsOf, newest } from './move.ts'
import { transition } from './orders.rules.ts'

export const parts = {
  branch: { select: { name: true, nameAr: true, acceptTimeoutMin: true, approveFirstRound: true, prepMinutes: true } }, tableSession: { select: { approvedAt: true, table: { select: { number: true } } } },
  delivery: { select: { id: true, status: true, riderUserId: true, lastLatitude: true, lastLongitude: true, locatedAt: true, rider: { select: { fullName: true } } } },
  items: { orderBy: { position: 'asc' }, include: { customizations: { orderBy: { id: 'asc' } } } }, adjustments: { select: { type: true, orderItemId: true, amountMinor: true } },
  payments: { orderBy: { id: 'desc' } }, history: { orderBy: newest },
} satisfies Prisma.OrderInclude
type Row = Prisma.OrderGetPayload<{ include: typeof parts }>
type Item = Prisma.OrderItemGetPayload<{ include: { customizations: true } }>

/** The four digits that the guest reads to the rider. They follow from the order, so they are never saved where somebody could read them. */
export const handoverCode = (keys: Keys, orderId: string) => String(hmac(keys.codes, `handover ${orderId}`).readUInt32BE(0) % 10_000).padStart(4, '0')

/** BR-53. The time that was promised when the order was accepted counts, if there is one. */
export const dueAt = (o: { scheduledFor: Date | null; estimatedReadyAt: Date | null; createdAt: Date; branch: { prepMinutes: number } }) => o.scheduledFor ?? o.estimatedReadyAt ?? new Date(o.createdAt.getTime() + o.branch.prepMinutes * 60_000)

export const nameOfDish = (i: Pick<Item, 'productName' | 'otherHalfProductName'>) => (i.otherHalfProductName ? `${i.productName} + ${i.otherHalfProductName}` : i.productName)
export const nameOfDishAr = (i: Pick<Item, 'productNameAr' | 'otherHalfProductNameAr' | 'otherHalfProductName'>) => (i.productNameAr && i.otherHalfProductName ? (i.otherHalfProductNameAr ? `${i.productNameAr} + ${i.otherHalfProductNameAr}` : null) : i.productNameAr)
const amount = { LIGHT: [' (light)', ' (خفيف)'], NORMAL: ['', ''], EXTRA: [' (extra)', ' (إضافي)'] } as const, side = { WHOLE: ['', ''], LEFT: [', left half', '، النصف الأيسر'], RIGHT: [', right half', '، النصف الأيمن'] } as const
const choice = (c: Item['customizations'][number], lang: 0 | 1) => `${c.quantity > 1 ? `${c.quantity} × ` : ''}${(lang ? c.optionNameAr : null) ?? c.optionName}${amount[c.intensity][lang]}${side[c.portion][lang]}`

const line = (i: Item) => ({
  id: i.id, productName: nameOfDish(i), productNameAr: nameOfDishAr(i), variantName: i.variantName, variantNameAr: i.variantNameAr, choices: i.customizations.map((c) => choice(c, 0)), choicesAr: i.customizations.map((c) => choice(c, 1)),
  quantity: i.quantity, unitPriceMinor: Number(i.unitPriceMinor), lineTotalMinor: Number(i.lineTotalMinor), guestId: i.tableGuestId, guestName: i.guestName, kitchenStage: i.kitchenStage,
  allergens: i.allergens, containsHaram: i.containsHaram, isHalal: i.isHalal, removed: i.removedNames, removedAr: i.removedNamesAr,
})
/** What is still in the order, without what was taken off. */
export const linesOf = (o: Pick<Row, 'items' | 'adjustments'>) => o.items.filter((i) => !o.adjustments.some((a) => a.type === 'VOID' && a.orderItemId === i.id)).map(line)
export const paymentsOf = (o: Pick<Row, 'payments' | 'tipMinor'>) => o.payments.map((p) => payment({ ...p, order: o, billShare: null }))
const canCancel = (o: Row, now: Date) => { try { transition(factsOf(o), 'CANCELLED', { type: 'CUSTOMER' }, now); return true } catch (e) { if (e instanceof DomainError) return false; throw e } }

/** An order as guests and staff read it. With `keys` for the guest: only they get the code for the rider. */
export function shown(o: Row, keys?: Keys, now = new Date()) {
  const onTheWay = o.status === 'OUT_FOR_DELIVERY', d = o.delivery, paid = o.payments.find((p) => isPaid(p.status)) ?? o.payments[0], eta = o.fulfilment === 'DELIVERY' ? o.estimatedDeliveryAt : o.estimatedReadyAt
  const isOver = ['DELIVERED', 'REJECTED', 'CANCELLED', 'REFUNDED'].includes(o.status), n = (x: bigint) => Number(x)
  return {
    id: o.id, orderNumber: String(o.orderNumber), status: o.status, fulfilment: o.fulfilment, createdAt: o.createdAt.toISOString(), branchId: o.branchId, branchName: o.branch.name, branchNameAr: o.branch.nameAr,
    tableNumber: o.tableSession?.table.number ?? null, roundNumber: o.roundNumber, paymentMethod: o.paymentMethod, paymentStatus: paid?.status ?? null, canCancel: canCancel(o, now),
    rejectReason: o.history.find((h) => h.toStatus === 'REJECTED')?.reason ?? null,
    items: linesOf(o),
    totals: { subtotalMinor: n(o.subtotalMinor), discountMinor: n(o.discountMinor), deliveryFeeMinor: n(o.deliveryFeeMinor), serviceChargeMinor: n(o.serviceChargeMinor), taxMinor: n(o.taxMinor), taxIncludedMinor: n(taxInside(o)), tipMinor: n(o.tipMinor), totalMinor: n(dueOf(o)), adjustmentsMinor: n(o.totalMinor - dueOf(o)), currency: o.currency },
    timeline: o.history.toReversed().map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString() })),
    tracking: {
      stage: o.kitchenStage, stageStartedAt: o.stageStartedAt?.toISOString() ?? null, stageExpectedSec: o.stageExpectedSec, etaAt: isOver ? null : eta?.toISOString() ?? null,
      // Where the rider is, is only for the way to this guest.
      rider: onTheWay && d?.rider ? { name: d.rider.fullName?.split(' ')[0] ?? '', phoneProxy: null, latitude: d.lastLatitude?.toNumber() ?? null, longitude: d.lastLongitude?.toNumber() ?? null, locatedAt: d.locatedAt?.toISOString() ?? null } : null,
      handoverCode: keys && o.fulfilment === 'DELIVERY' && ['READY', 'OUT_FOR_DELIVERY'].includes(o.status) ? handoverCode(keys, o.id) : null,
    },
  }
}
/** For the staff, with who did what. Phone and address only for people who may see customers: a cook does not need them. */
export async function shownToStaff(db: Database, rows: Row[], seesCustomers: (branchId: string) => boolean) {
  const ids = rows.flatMap((o) => o.history.flatMap((h) => h.actorUserId ?? [])), names = new Map((await db.q.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, fullName: true } })).map((u) => [u.id, u.fullName]))
  const who = { CUSTOMER: 'Customer', STAFF: 'Staff', SYSTEM: 'System', PROVIDER: 'Payment provider' } as const
  return rows.map((o) => ({
    order: shown(o), source: o.source, tableNumber: o.tableSession?.table.number ?? null, contactName: o.contactName, version: o.version, scheduledFor: o.scheduledFor?.toISOString() ?? null, dueAt: dueAt(o).toISOString(), note: o.deliveryNote,
    delivery: o.delivery && { id: o.delivery.id, status: o.delivery.status, riderUserId: o.delivery.riderUserId, riderName: o.delivery.rider?.fullName ?? null }, payments: paymentsOf(o),
    ...(seesCustomers(o.branchId) ? { contactPhone: o.contactPhone, deliveryAddress: o.deliveryAddress } : { contactPhone: null, deliveryAddress: null }),
    history: o.history.toReversed().map((h) => ({ toStatus: h.toStatus, actor: names.get(h.actorUserId ?? '') ?? who[h.actorType], reason: h.reason, at: h.createdAt.toISOString() })),
  }))
}
