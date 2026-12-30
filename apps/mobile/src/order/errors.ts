import type { Result, World } from '@hbz/fixtures'
import { moneyInText, type Lang, type Text } from '@hbz/shared'

/** Words from docs/02-product-specification/error-states.md. Screens switch on the code, never on text. */
export function wordsFor(r: Extract<Result, { ok: false }>, w: World, lang: Lang): Text {
  const money = (v: unknown) => moneyInText(Number(v ?? 0), w.settings.currency, lang), d = r.detail ?? {}
  switch (r.code) {
    case 'OUT_OF_ZONE': return ['We do not deliver there yet.', 'لا نوصل إلى هذا العنوان بعد.']
    case 'BELOW_MINIMUM': return [`Add ${money(d.missing)} more for delivery.`, `أضف أصنافًا بقيمة ${money(d.missing)} لنتمكن من التوصيل.`]
    case 'BRANCH_CLOSED': return ['The kitchen is closed right now. Pick a later time and we will have it ready.', 'المطبخ مغلق الآن. اختر وقتًا لاحقًا وسنجهّزه لك.']
    case 'ITEM_UNAVAILABLE': return [`We just ran out of ${d.item ?? 'something'}.`, `نفد ${d.itemAr ?? 'أحد المكونات'} للتو.`]
    case 'COUPON_INVALID': return ['This code does not work for this order.', 'هذا الرمز لا يصلح لهذا الطلب.']
    case 'PRICE_CHANGED': return [`The total is now ${money(d.new)}, not ${money(d.old)}.`, `المجموع الآن ${money(d.new)} بدل ${money(d.old)}.`]
    case 'CART_EMPTY': return ['Your order is empty.', 'طلبك فارغ.']
    case 'ORDER_NOT_CANCELLABLE': return ['The kitchen has already started, so it cannot be cancelled here. Call us and we will help.', 'بدأ المطبخ بالتحضير، لذلك لا يمكن الإلغاء من هنا. اتصل بنا وسنساعدك.']
    default: return ['Something went wrong on our side.', 'حدث خطأ من جهتنا.']
  }
}
