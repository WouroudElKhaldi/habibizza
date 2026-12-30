import { billOf, seedWorld, type Order, type Text, type World } from '@/lib/api'
import { slowest, stageName } from '@/orders/order'

export type Screen = 'kitchen' | 'desk' | 'waiter' | 'till' | 'rider'
/** Where one order stands, and the one thing someone has to do now. No `on` means: the guest is next. */
export type Journey = { steps: Text[]; at: number; now: Text; on?: Screen; as?: string; pay?: boolean; stopped?: boolean; done?: boolean }

const phoneSteps = (o: Order): Text[] => [['Ordered', 'طُلب'], ['Accepted', 'قُبل'], ['Cooking', 'يُطهى'], ['Ready', 'جاهز'], ...(o.fulfilment === 'DELIVERY' ? [['On the way', 'في الطريق'], ['Delivered', 'وصل']] : [['Collected', 'استُلم']]) as Text[]]
const tableSteps: Text[] = [['Ordered', 'طُلب'], ['Approved', 'وُوفق عليه'], ['Cooking', 'يُطهى'], ['Ready', 'جاهز'], ['Served', 'قُدّم'], ['Paid', 'دُفع']]

const cooking = (o: Order): Pick<Journey, 'at' | 'now' | 'on'> => {
  const stage = slowest(o)
  return stage === 'QUEUED' ? { at: 1, on: 'kitchen', now: ['It is in the kitchen. Tap “Oven” on the ticket.', 'وصل إلى المطبخ. اضغط «الفرن» على البطاقة.'] }
    : { at: 2, on: 'kitchen', now: [`The kitchen has it at: ${stageName[stage][0]}. Tap the next step on the ticket.`, `المطبخ الآن في مرحلة: ${stageName[stage][1]}. اضغط الخطوة التالية على البطاقة.`] }
}

export function journeyOf(w: World, o: Order): Journey {
  const steps = o.fulfilment === 'DINE_IN' ? tableSteps : phoneSteps(o)
  if (o.status === 'REJECTED' || o.status === 'CANCELLED' || o.status === 'REFUNDED') return { steps, at: 0, stopped: true, now: ['This order was stopped. Place a new one.', 'أُوقف هذا الطلب. اطلب من جديد.'] }
  if (o.status === 'CONFIRMED' || o.status === 'PREPARING') return { steps, ...cooking(o) }

  if (o.fulfilment === 'DINE_IN') {
    if (o.status === 'PENDING') return { steps, at: 0, on: 'waiter', now: ['The waiter must say yes first. Tap “Yes, send”.', 'يجب أن يوافق النادل أولًا. اضغط «نعم، أرسل».'] }
    if (o.status === 'READY') return { steps, at: 3, on: 'waiter', now: ['Ready to carry. The waiter taps “Served”.', 'جاهز للتقديم. يضغط النادل «قُدّم».'] }
    const s = o.sessionId ? w.sessions[o.sessionId] : undefined, bill = s && billOf(w, s.id)
    if (!s || !bill || s.status === 'CLOSED') return { steps, at: 5, done: true, now: ['Paid, and the table is free again. Done!', 'دُفعت الفاتورة والطاولة فارغة من جديد. انتهى!'] }
    if (bill.remainingMinor === 0) return { steps, at: 5, on: 'waiter', pay: true, now: ['All paid. The waiter closes the table.', 'دُفع الكل. يغلق النادل الطاولة.'] }
    if (s.shares.some((x) => x.status === 'LOCKED' && x.method !== 'WHISH')) return { steps, at: 4, on: 'waiter', pay: true, now: ['The guest wants to pay. The waiter takes the money.', 'يريد الضيف الدفع. يستلم النادل المال.'] }
    return { steps, at: 4, now: ['Enjoy! When you are finished, tap “Bill” on the table page.', 'صحتين! عند الانتهاء اضغط «الفاتورة» في صفحة الطاولة.'] }
  }

  if (o.status === 'PENDING') {
    if (o.payment.status === 'PENDING' && o.payment.method === 'WHISH') return { steps, at: 0, now: ['Finish paying on the phone.', 'أكمل الدفع على الهاتف.'] }
    if (o.payment.status === 'PENDING') return { steps, at: 0, on: 'desk', now: ['Check that the money arrived on Whish.', 'تأكد من وصول المبلغ على ويش.'] }
    return { steps, at: 0, on: 'desk', now: ['Someone must accept it. Tap “Accept”.', 'يجب أن يقبله أحد. اضغط «اقبل».'] }
  }
  if (o.status === 'READY' && o.fulfilment === 'DELIVERY') return o.delivery?.riderId
    ? { steps, at: 3, on: 'rider', as: o.delivery.riderId, now: ['Packed. The rider taps “Picked up”.', 'جاهز في الكيس. يضغط السائق «أخذت الطلب».'] }
    : { steps, at: 3, on: 'desk', now: ['Packed. Tap “Choose a rider”.', 'جاهز في الكيس. اضغط «اختر سائقًا».'] }
  if (o.status === 'READY') return o.payment.status === 'CAPTURED'
    ? { steps, at: 3, on: 'desk', now: ['Packed and paid. Tap “Hand it over”.', 'جاهز ومدفوع. اضغط «سلّم الطلب».'] }
    : { steps, at: 3, on: 'till', now: ['Packed. They pay at the counter.', 'جاهز. يدفع الزبون عند الصندوق.'] }
  if (o.status === 'OUT_FOR_DELIVERY') return {
    steps, at: 4, on: 'rider', ...(o.delivery?.riderId ? { as: o.delivery.riderId } : {}),
    now: o.delivery?.status === 'ARRIVED' ? ['At the door. Tap “Hand it over” and type the 4 digits from the phone.', 'عند الباب. اضغط «سلّم الطلب» واكتب الأرقام الأربعة من الهاتف.'] : ['On the way. The rider taps “I am here” at the door.', 'في الطريق. يضغط السائق «وصلت» عند الباب.'],
  }
  return { steps, at: steps.length - 1, done: true, now: ['With the customer. Done!', 'وصل إلى الزبون. انتهى!'] }
}

/** The demo starts with orders of its own. Everything with a higher number was placed by the person who is trying it. */
let seeded: number | undefined
const lastSeeded = () => (seeded ??= Math.max(...seedWorld(Date.now()).orders.map((o) => o.number)))
const newest = (list: Order[]) => list.reduce<Order | undefined>((a, b) => (!a || b.number > a.number ? b : a), undefined)
export const phoneOrder = (w: World) => newest(w.orders.filter((o) => o.source === 'APP' && o.fulfilment !== 'DINE_IN' && o.number > lastSeeded()))
export const tableOrder = (w: World, tableNumber: string) => newest(w.orders.filter((o) => o.fulfilment === 'DINE_IN' && o.tableNumber === tableNumber && o.number > lastSeeded()))
