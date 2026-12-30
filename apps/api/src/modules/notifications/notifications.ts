import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import type { OrderStatus, PaymentMethod, Prisma } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import type { Handler } from '../../outbox.ts'
import { customer } from '../access/access.ts'
import { pageAfter } from '../orders/orders.ts'
import { isOpen } from '../payments/payments.rules.ts'
import { isCash } from '../payments/ways.ts'

type Words = Record<'en' | 'ar', (number: string, branch: string) => [title: string, body: string]>
/** What a customer hears about an order. The other steps are only on the tracking screen. */
const words: Partial<Record<OrderStatus, Words>> = {
  CONFIRMED: { en: (n) => ['We are making your order', `Order #${n} is confirmed.`], ar: (n) => ['نحضّر طلبك الآن', `تم تأكيد الطلب رقم ${n}.`] },
  READY: { en: (n, b) => ['Your order is ready', `Order #${n} is waiting for you in ${b}.`], ar: (n, b) => ['طلبك جاهز', `الطلب رقم ${n} بانتظارك في ${b}.`] },
  OUT_FOR_DELIVERY: { en: (n) => ['Your order is on the way', `Order #${n} has left the restaurant.`], ar: (n) => ['طلبك في الطريق', `غادر الطلب رقم ${n} المطعم.`] },
  DELIVERED: { en: (n) => ['Enjoy your meal', `You can now rate the dishes of order #${n}.`], ar: (n) => ['صحتين وعافية', `يمكنك الآن تقييم أطباق الطلب رقم ${n}.`] },
  REJECTED: { en: (n) => ['We could not take your order', `Open order #${n} to see why.`], ar: (n) => ['تعذّر علينا قبول طلبك', `افتح الطلب رقم ${n} لمعرفة السبب.`] },
  CANCELLED: { en: (n) => ['Your order was cancelled', `Open order #${n} to see why.`], ar: (n) => ['أُلغي طلبك', `افتح الطلب رقم ${n} لمعرفة السبب.`] },
}

/** A worker that was away for an hour says nothing that is over by now. Money of a cancelled order can go back in the same second. */
const stillTrue: Partial<Record<OrderStatus, readonly OrderStatus[]>> = { CONFIRMED: ['CONFIRMED', 'PREPARING'], REJECTED: ['REJECTED', 'REFUNDED'], CANCELLED: ['CANCELLED', 'REFUNDED'] }

const orderParts = { id: true, orderNumber: true, userId: true, status: true, fulfilment: true, currencyExponent: true, branch: { select: { name: true, nameAr: true } }, user: { select: { locale: true, status: true } } } satisfies Prisma.OrderSelect
type Order = Prisma.OrderGetPayload<{ select: typeof orderParts }>
/** The key makes it one message, however often the event comes. Guests without an account have no inbox, and at a table the waiter tells. */
async function say(tx: Tx, o: Order, type: string, key: string, words: Words) {
  if (!o.userId || o.user?.status !== 'ACTIVE' || o.fulfilment === 'DINE_IN') return
  const isArabic = o.user.locale === 'ar', [title, body] = words[isArabic ? 'ar' : 'en'](String(o.orderNumber), (isArabic ? o.branch.nameAr : null) ?? o.branch.name)
  await tx.notification.createMany({ data: { id: newId(), userId: o.userId, channel: 'IN_APP', status: 'SENT', sentAt: new Date(), type, title, body, data: { orderId: o.id }, dedupeKey: `${key}:IN_APP` }, skipDuplicates: true })
}

/** One message per order and step at most. */
export const orderMessage: Handler = async (job, tx) => {
  const status = job.data['status'] as OrderStatus, text = words[status]
  const o = text && job.about ? await tx.order.findUnique({ where: { id: job.about }, select: { ...orderParts, history: { where: { toStatus: status }, orderBy: { id: 'desc' }, take: 1, select: { actorType: true } } } }) : null
  if (!text || !o || !(stillTrue[status] ?? [status]).includes(o.status) || (status === 'READY' && o.fulfilment !== 'PICKUP')) return
  // Who cancelled it themselves knows.
  if (status === 'CANCELLED' && o.history[0]?.actorType === 'CUSTOMER') return
  await say(tx, o, `order.${status}`, `order:${o.id}:${status}`, text)
}

const declined: Words = { en: (n) => ['Your payment did not go through', `You were not charged. Open order #${n} to try again.`], ar: (n) => ['لم تتم عملية الدفع', `لم يُخصم أي مبلغ. افتح الطلب رقم ${n} للمحاولة مرة أخرى.`] }
// Nobody finished it. Whish has not said that no money moved, so neither do we.
const unfinished: Words = { en: (n) => ['Your payment was not finished', `Open order #${n} to pay.`], ar: (n) => ['لم تكتمل عملية الدفع', `افتح الطلب رقم ${n} للدفع.`] }
const checking: Words = { en: (n) => ['We are checking your payment', `Please do not pay again for order #${n}.`], ar: (n) => ['نتحقق من الدفع', `لا تدفع مرة أخرى عن الطلب رقم ${n}.`] }

/** The order waits for another try. Whoever has tried again already knows. */
export const paymentFailed: Handler = async (job, tx) => {
  const p = job.about ? await tx.payment.findUnique({ where: { id: job.about }, select: { id: true, failureCode: true, order: { select: orderParts } } }) : null
  if (p?.order?.status === 'PAYMENT_FAILED') await say(tx, p.order, 'payment.failed', `payment:${p.id}:FAILED`, p.failureCode === 'DECLINED' ? declined : unfinished)
}
/** Whish gave no answer for half an hour. The other alarms are for the staff. */
export const paymentUnknown: Handler = async (job, tx) => {
  const p = job.data['what'] === 'unknown' && job.about ? await tx.payment.findUnique({ where: { id: job.about }, select: { id: true, status: true, failureCode: true, order: { select: orderParts } } }) : null
  if (p?.order?.status === 'PENDING' && isOpen(p.status) && p.failureCode === 'UNKNOWN') await say(tx, p.order, 'payment.checking', `payment:${p.id}:CHECKING`, checking)
}

/** Whole minor units to text, never through a float. The marks keep $3.00 from turning around in an Arabic sentence. */
const money = (minor: bigint, currency: string, digits: number) => `\u2066${new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(`${minor}E-${digits}` as Intl.StringNumericLiteral)}\u2069`
const back = (method: PaymentMethod, sum: string): Words => {
  const [en, ar] = isCash(method) ? ['in cash', 'نقدًا'] : method === 'ONLINE_CARD' ? ['to your card', 'إلى بطاقتك'] : ['by Whish', 'عبر ويش']
  return { en: (n) => ['Your money is back', `We gave you back ${sum} ${en} for order #${n}.`], ar: (n) => ['أعدنا إليك المبلغ', `أعدنا إليك ${sum} ${ar} عن الطلب رقم ${n}.`] }
}
/** Only when it is done: a refund that somebody asked for or agreed to is not money yet. */
export const moneyBack: Handler = async (job, tx) => {
  const r = job.about ? await tx.refund.findUnique({ where: { id: job.about }, select: { id: true, status: true, amountMinor: true, payment: { select: { method: true, currency: true, order: { select: orderParts } } } } }) : null, o = r?.payment.order
  if (r?.status === 'SUCCEEDED' && o) await say(tx, o, 'refund.done', `refund:${r.id}`, back(r.payment.method, money(r.amountMinor, r.payment.currency, o.currencyExponent)))
}

/** The inbox in the app. */
export class Inbox {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** The newest first. */
  async list({ query }: Input) {
    const limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor'])
    const rows = await this.db.q.notification.findMany({ where: { userId: customer().userId, channel: 'IN_APP', ...(after ? { id: { lt: after } } : {}) }, orderBy: { id: 'desc' }, take: limit + 1 })
    return { items: rows.slice(0, limit).map(({ id, type, title, body, data, readAt, createdAt }) => ({ id, type, title, body, orderId: (data as { orderId?: string } | null)?.orderId ?? null, readAt: readAt?.toISOString() ?? null, createdAt })), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  async read({ body: { ids } }: Input<{ ids: string[] }>) {
    await this.db.q.notification.updateMany({ where: { id: { in: ids }, userId: customer().userId, channel: 'IN_APP', readAt: null }, data: { readAt: new Date(), status: 'READ' } })
  }
}
Inject(Database)(Inbox, undefined, 0)
Controller()(Inbox)
route(Inbox, 'list', 'GET /me/notifications')
route(Inbox, 'read', 'POST /me/notifications/read')
