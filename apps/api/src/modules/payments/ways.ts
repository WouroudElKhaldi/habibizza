import { setting } from '../../business.ts'
import type { Database } from '../../database.ts'
import type { FulfilmentType, PaymentMethod } from '../../generated/prisma/enums.ts'
import { wrong } from '../../text.ts'

export const isCash = (method: string) => method.startsWith('CASH')
/** Refuses a way to pay that does not fit this order: where it goes, how much it is, and who asks (BR-35). */
export async function checkWay(db: Database, method: PaymentMethod, o: { fulfilment: FulfilmentType; totalMinor: bigint; contactPhone: string | null }, { codLimitMinor }: { codLimitMinor: bigint }) {
  const delivery = o.fulfilment === 'DELIVERY'
  // The restaurant's own QR code hangs at the till.
  if (isCash(method) ? method !== (delivery ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP') : method === 'WHISH_QR' && delivery) throw wrong('paymentMethod', 'fulfilment')
  if (method !== 'CASH_ON_DELIVERY') return
  if (o.totalMinor > codLimitMinor) throw wrong('paymentMethod', 'cashLimit')
  const most = await setting(db, 'orders.refusedDeliveriesBeforeOnlineOnly')
  if (most > 0 && o.contactPhone && (await db.q.delivery.count({ where: { status: 'FAILED', order: { contactPhone: o.contactPhone } } })) >= most) throw wrong('paymentMethod', 'onlineOnly')
}
