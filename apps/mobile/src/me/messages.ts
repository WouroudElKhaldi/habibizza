import type { Order, OrderStatus } from '@hbz/fixtures'
import type { Text } from '@hbz/shared'

export type Message = { id: string; orderId: string; at: number; title: Text; body: Text }
/** The same words as the server's inbox. The other steps are only on the tracking screen. */
const words: Partial<Record<OrderStatus, (n: number, place: string) => [title: Text, body: Text]>> = {
  CONFIRMED: (n) => [['We are making your order', 'نحضّر طلبك الآن'], [`Order #${n} is confirmed.`, `تم تأكيد الطلب رقم ${n}.`]],
  READY: (n, p) => [['Your order is ready', 'طلبك جاهز'], [`Order #${n} is waiting for you${p && ` in ${p}`}.`, `الطلب رقم ${n} بانتظارك${p && ` في ${p}`}.`]],
  OUT_FOR_DELIVERY: (n) => [['Your order is on the way', 'طلبك في الطريق'], [`Order #${n} has left the restaurant.`, `غادر الطلب رقم ${n} المطعم.`]],
  DELIVERED: (n) => [['Enjoy your meal', 'صحتين وعافية'], [`You can now rate the dishes of order #${n}.`, `يمكنك الآن تقييم أطباق الطلب رقم ${n}.`]],
  REJECTED: (n) => [['We could not take your order', 'تعذّر علينا قبول طلبك'], [`Open order #${n} to see why.`, `افتح الطلب رقم ${n} لمعرفة السبب.`]],
  CANCELLED: (n) => [['Your order was cancelled', 'أُلغي طلبك'], [`Open order #${n} to see why.`, `افتح الطلب رقم ${n} لمعرفة السبب.`]],
  PAYMENT_FAILED: (n) => [['Your payment did not go through', 'لم تتم عملية الدفع'], [`You were not charged. Open order #${n} to try again.`, `لم يُخصم أي مبلغ. افتح الطلب رقم ${n} للمحاولة مرة أخرى.`]],
  REFUNDED: (n) => [['Your money is back', 'أعدنا إليك المبلغ'], [`We gave you back the money for order #${n}.`, `أعدنا إليك مبلغ الطلب رقم ${n}.`]],
}
/** What the pretend restaurant would have written about these orders, the newest first. At a table the waiter tells. */
export const messagesOf = (orders: Order[], placeOf: (id: string) => string): Message[] => orders.filter((o) => o.fulfilment !== 'DINE_IN').flatMap((o) => o.history.flatMap((h, i) => {
  // A rider brings it: no "ready". And who cancelled it themselves knows.
  if ((h.status === 'READY' && o.fulfilment !== 'PICKUP') || (h.status === 'CANCELLED' && h.by === 'Guest')) return []
  const say = words[h.status]?.(o.number, placeOf(o.id))
  return say ? [{ id: `${o.id}:${i}`, orderId: o.id, at: h.at, title: say[0], body: say[1] }] : []
})).sort((a, b) => b.at - a.at)
