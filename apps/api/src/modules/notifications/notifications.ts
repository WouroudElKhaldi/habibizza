import { Controller, Inject } from '@nestjs/common'
import { Database } from '../../database.ts'
import type { OrderStatus } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import type { Handler } from '../../outbox.ts'
import { customer } from '../access/access.ts'
import { pageAfter } from '../orders/orders.ts'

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

/** One message per order and step at most, however often the event comes. At a table the waiter tells. */
export const orderMessage: Handler = async (job, tx) => {
  const status = job.data['status'] as OrderStatus, say = words[status]
  const o = say && job.about ? await tx.order.findUnique({ where: { id: job.about }, select: { id: true, orderNumber: true, userId: true, fulfilment: true, branch: { select: { name: true, nameAr: true } }, user: { select: { locale: true, status: true } }, history: { where: { toStatus: status }, orderBy: { id: 'desc' }, take: 1, select: { actorType: true } } } }) : null
  if (!say || !o?.userId || o.user?.status !== 'ACTIVE' || o.fulfilment === 'DINE_IN' || (status === 'READY' && o.fulfilment !== 'PICKUP')) return
  // Who cancelled it themselves knows.
  if (status === 'CANCELLED' && o.history[0]?.actorType === 'CUSTOMER') return
  const isArabic = o.user.locale === 'ar', [title, body] = say[isArabic ? 'ar' : 'en'](String(o.orderNumber), (isArabic ? o.branch.nameAr : null) ?? o.branch.name)
  await tx.notification.createMany({ data: { id: newId(), userId: o.userId, channel: 'IN_APP', status: 'SENT', sentAt: new Date(), type: `order.${status}`, title, body, data: { orderId: o.id }, dedupeKey: `order:${o.id}:${status}:IN_APP` }, skipDuplicates: true })
}

/** The inbox in the app. */
export class Inbox {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  /** The newest first. */
  async list({ query }: Input) {
    const limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor'])
    const rows = await this.db.q.notification.findMany({ where: { userId: customer().userId, channel: 'IN_APP', ...(after ? { id: { lt: after } } : {}) }, orderBy: { id: 'desc' }, take: limit + 1 })
    return { items: rows.slice(0, limit).map(({ id, type, title, body, readAt, createdAt }) => ({ id, type, title, body, readAt: readAt?.toISOString() ?? null, createdAt })), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  async read({ body: { ids } }: Input<{ ids: string[] }>) {
    await this.db.q.notification.updateMany({ where: { id: { in: ids }, userId: customer().userId, channel: 'IN_APP', readAt: null }, data: { readAt: new Date(), status: 'READ' } })
  }
}
Inject(Database)(Inbox, undefined, 0)
Controller()(Inbox)
route(Inbox, 'list', 'GET /me/notifications')
route(Inbox, 'read', 'POST /me/notifications/read')
