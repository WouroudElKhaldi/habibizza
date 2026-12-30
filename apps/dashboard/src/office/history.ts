import type { Text } from '@hbz/shared'

/** What the server calls an action, in words. A test looks up every action of the server here. */
export const actionWords: Record<string, Text> = {
  'account.copy_asked': ['Asked for their data', 'طلب نسخة من بياناته'], 'account.deleted': ['Account deleted', 'حُذف الحساب'],
  'branch.added': ['Branch added', 'أُضيف فرع'], 'branch.changed': ['Branch changed', 'عُدّل الفرع'], 'branch.hours': ['Opening hours changed', 'تغيّرت أوقات الدوام'], 'branch.zones': ['Delivery areas changed', 'تغيّرت مناطق التوصيل'],
  'cash.opened': ['Drawer opened', 'فُتح الدرج'], 'cash.moved': ['Cash moved', 'حركة نقد'], 'cash.closed': ['Drawer closed', 'أُغلق الدرج'], 'cash.closedFor': ['Drawer closed for somebody else', 'أُغلق درج شخص آخر'],
  'catalogue.imported': ['Catalogue import', 'استيراد من الكتالوج'], 'category.added': ['Category added', 'أُضيف قسم'], 'category.changed': ['Category changed', 'عُدّل القسم'],
  'device.paired': ['Tablet paired', 'رُبط جهاز'], 'device.unpaired': ['Tablet removed', 'أُزيل جهاز'], 'home.changed': ['First page changed', 'تغيّرت الصفحة الأولى'],
  'ingredient.back': ['Back in stock', 'متوفر من جديد'], 'ingredient.finished': ['Marked as finished', 'سُجّل أنه نفد'],
  'look.added': ['New look drafted', 'مسودة مظهر جديدة'], 'look.changed': ['Look changed', 'عُدّل المظهر'], 'look.published': ['Look published', 'نُشر المظهر'],
  'media.upload': ['Picture uploaded', 'رُفعت صورة'], 'option.back': ['Choice is back', 'الخيار متوفر من جديد'], 'option.finished': ['Choice marked as finished', 'سُجّل أن الخيار نفد'],
  'optionGroup.added': ['Choices added', 'أُضيفت خيارات'], 'optionGroup.changed': ['Choices changed', 'عُدّلت الخيارات'],
  'order.placed': ['Order placed', 'سُجّل طلب'], 'order.status': ['Order moved on', 'انتقل الطلب'], 'owner.link_made': ['Sign-in link made for the owner', 'أُنشئ رابط دخول للمالك'], 'password.changed': ['Password changed', 'تغيّرت كلمة المرور'],
  'payment.captured': ['Payment received', 'وصلت دفعة'], 'plan.changed': ['Floor plan changed', 'عُدّل مخطط الصالة'],
  'product.added': ['Dish added', 'أُضيف طبق'], 'product.archived': ['Dish removed', 'أُزيل الطبق'], 'product.restored': ['Dish brought back', 'أُعيد الطبق'], 'product.back': ['Dish is back', 'الطبق متوفر من جديد'], 'product.finished': ['Dish marked as finished', 'سُجّل أن الطبق نفد'],
  'product.changed': ['Menu edited', 'عُدّلت القائمة'], 'product.groups': ['Choices of a dish changed', 'عُدّلت خيارات طبق'], 'product.prices': ['Prices changed', 'تغيّرت الأسعار'],
  'promotion.added': ['Promotion added', 'أُضيف عرض'], 'promotion.changed': ['Promotion changed', 'عُدّل العرض'], 'promotion.code_changed': ['Code changed', 'عُدّل الرمز'], 'promotion.codes_added': ['Codes added', 'أُضيفت رموز'],
  'rate.changed': ['Cash rate changed', 'تغيّر سعر الصرف'], 'charges.changed': ['Tax and service changed', 'تغيّرت الضريبة والخدمة'],
  'payment.sent-back': ['Wrong amount sent back', 'أُعيد مبلغ غير صحيح'],
  'refund.approved': ['Refund approved', 'قُبل الاسترداد'], 'refund.by-hand': ['Refund sent by hand', 'أُرسل الاسترداد يدويًا'], 'refund.denied': ['Refund denied', 'رُفض الاسترداد'], 'refund.done': ['Refund done', 'تم الاسترداد'], 'refund.requested': ['Refund requested', 'طُلب استرداد'],
  'review.moderated': ['Review shown or hidden', 'أُظهر تقييم أو أُخفي'], 'ticket.changed': ['Complaint answered', 'أُجيب على شكوى'], 'delivery.assigned': ['Rider chosen', 'اختير السائق'], 'delivery.status': ['Delivery moved on', 'انتقل التوصيل'], 'order.adjusted': ['Order adjusted', 'عُدّل الطلب'],
  'role.added': ['Role added', 'أُضيف دور'], 'role.changed': ['Role changed', 'عُدّل الدور'], 'role.removed': ['Role deleted', 'حُذف الدور'], 'session.token_reused': ['Strange sign-in stopped', 'أُوقف دخول مريب'], 'setting.changed': ['Settings changed', 'تغيّرت الإعدادات'],
  'staff.access_changed': ['Access changed', 'تغيّرت الصلاحيات'], 'staff.authenticator_set': ['Second step set up', 'أُعدّت الخطوة الثانية'], 'staff.changed': ['Person changed', 'عُدّل موظف'], 'staff.invited': ['Person added', 'أُضيف موظف'], 'staff.pin_set': ['PIN set', 'عُيّن رمز الدخول'], 'staff.pin_sign_in': ['Signed in on a tablet', 'دخول من جهاز'], 'staff.recovery_code_used': ['Recovery code used', 'استُخدم رمز احتياطي'], 'staff.sign_in': ['Signed in', 'تسجيل دخول'],
  'table.added': ['Table added', 'أُضيفت طاولة'], 'table.approved': ['Table approved', 'قُبلت الطاولة'], 'table.changed': ['Table saved', 'حُفظت الطاولة'], 'table.closed': ['Table closed', 'أُغلقت الطاولة'], 'table.code_replaced': ['QR code replaced', 'استُبدل الرمز'], 'table.moved': ['Table moved', 'نُقلت الطاولة'], 'table.opened': ['Table opened', 'فُتحت الطاولة'],
}
const values: Record<string, Text> = {
  PENDING: ['waiting', 'بالانتظار'], CONFIRMED: ['accepted', 'مقبول'], PREPARING: ['in the kitchen', 'في المطبخ'], READY: ['ready', 'جاهز'], OUT_FOR_DELIVERY: ['on its way', 'في الطريق'], DELIVERED: ['delivered', 'سُلّم'], PAYMENT_FAILED: ['payment failed', 'فشل الدفع'], REJECTED: ['rejected', 'مرفوض'], CANCELLED: ['cancelled', 'ملغى'], REFUNDED: ['refunded', 'مسترد'],
  ACTIVE: ['active', 'فعّال'], SUSPENDED: ['suspended', 'معطّل'], DELIVERY: ['delivery', 'توصيل'], PICKUP: ['pickup', 'استلام'], DINE_IN: ['at a table', 'على الطاولة'],
  CASH_ON_DELIVERY: ['cash', 'نقدًا'], CASH_ON_PICKUP: ['cash', 'نقدًا'], CASH_AT_TABLE: ['cash', 'نقدًا'], WHISH: ['Whish', 'ويش'], WHISH_QR: ['Whish QR', 'رمز ويش'], ONLINE_CARD: ['card', 'بطاقة'], PAY_IN: ['cash in', 'إدخال نقد'], PAY_OUT: ['cash out', 'إخراج نقد'],
  PERCENTAGE: ['percent off', 'نسبة'], FIXED_AMOUNT: ['amount off', 'مبلغ'], FREE_DELIVERY: ['free delivery', 'توصيل مجاني'],
  Customer: ['Customer', 'زبون'], System: ['System', 'النظام'], 'Payment provider': ['Payment provider', 'مزوّد الدفع'], Staff: ['Staff', 'الموظفون'],
}
export const word = (x: string): Text => values[x] ?? [x, x]
export const actionText = (action: string): Text => actionWords[action] ?? (action.startsWith('payment.alarm.') ? ['A payment needs a look', 'دفعة تحتاج إلى مراجعة'] : [action, action])

const plain = (x: unknown): x is string | number => (typeof x === 'string' && x !== '' && x !== '(hidden)' && !/^[0-9a-f-]{36}$/.test(x)) || typeof x === 'number'
/** The part of a change that says something to a person. Private values never reach the screen: the server hides them already. */
export function detailText(about: string | null | undefined, changes: Record<string, unknown> | null, money: (minor: number, lang: 'en' | 'ar', currency?: string) => string): Text {
  const out: Text[] = about ? [[about, about]] : [], add = (x: Text) => { if (!out.some((o) => o[0] === x[0])) out.push(x) }, c = changes ?? {}
  const step = (v: unknown): Text | undefined => {
    if (plain(v)) return word(String(v))
    const { from, to } = (v ?? {}) as { from?: unknown; to?: unknown }
    if (!plain(from) || !plain(to)) return undefined
    const a = word(String(from)), b = word(String(to))
    return from === to ? a : [`${a[0]} → ${b[0]}`, `${a[1]} ← ${b[1]}`]
  }
  for (const k of ['role', 'product', 'category', 'group', 'look', 'name', 'table', 'code', 'fulfilment', 'type', 'method', 'reason', 'reference']) { const x = step(c[k]); if (x) add(x) }
  const moved = step(c); if (moved) add(moved)
  // Prices per size: only the ones that changed.
  const from = c['from'] as Record<string, unknown> | null | undefined, to = c['to'] as Record<string, unknown> | null | undefined
  if (from && to && typeof from === 'object' && typeof to === 'object') for (const [size, now] of Object.entries(to)) {
    const was = from[size]
    if (typeof now === 'number' && now !== was) add(typeof was === 'number' ? [`${size} ${money(was, 'en')} → ${money(now, 'en')}`, `${size} ${money(was, 'ar')} ← ${money(now, 'ar')}`] : [`${size} ${money(now, 'en')}`, `${size} ${money(now, 'ar')}`])
  }
  const status = c['status'] as { from?: unknown; to?: unknown } | undefined; if (status && typeof status === 'object' && status.from !== status.to) { const x = step(status); if (x) add(x) }
  for (const k of ['amountMinor', 'totalMinor', 'priceMinor', 'writtenOffMinor']) if (plain(c[k])) { const at = typeof c['currency'] === 'string' ? c['currency'] : undefined; add([money(Number(c[k]), 'en', at), money(Number(c[k]), 'ar', at)]) }
  if (Array.isArray(c['pizzas'])) add([`${c['pizzas'].slice(0, 4).join(', ')}${c['pizzas'].length > 4 ? ` +${c['pizzas'].length - 4}` : ''}`, `${c['pizzas'].slice(0, 4).join('، ')}${c['pizzas'].length > 4 ? ` +${c['pizzas'].length - 4}` : ''}`])
  return [out.map((x) => x[0]).join(' · '), out.map((x) => x[1]).join(' · ')]
}
