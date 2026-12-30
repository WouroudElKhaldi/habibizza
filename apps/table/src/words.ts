import { ingredient, type Bill, type Method, type Pick, type Product } from '@hbz/fixtures'
import type { T, Text } from '@hbz/shared'

const name = (k: string, t: T) => t(ingredient(k).name, ingredient(k).nameAr)
export const methodName: Record<Method, Text> = { WHISH: ['Whish', 'Whish'], WHISH_QR: ['Our Whish QR code', 'رمز Whish الخاص بنا'], CASH_AT_TABLE: ['Cash to the waiter', 'نقدًا للنادل'], CASH_ON_DELIVERY: ['Cash', 'نقدًا'], CASH_ON_PICKUP: ['Cash', 'نقدًا'] }
/** What is already inside the prices of the dishes on the bill. */
export const inPrices = ({ totals: q, adjustedMinor = 0 }: Bill, t: T) => ([[t('Discount', 'خصم'), q.discountMinor], [t('Taken off', 'حُسم'), adjustedMinor], [t('Service', 'خدمة'), q.serviceChargeMinor], [t('Tax', 'ضريبة'), q.taxMinor], [t('Tax included', 'الضريبة مشمولة'), q.taxMinor ? 0 : q.taxIncludedMinor]] as [string, number][]).filter(([, n]) => n > 0)
/** One readable line of everything that differs from the menu. */
export function pickWords(p: Product, pick: Pick, t: T, tx: (x: Text) => string) {
  const v = p.variants.length > 1 ? p.variants.find((x) => x.code === pick.size) : undefined
  return [
    v && tx(v.name), pick.crust && name(pick.crust, t), pick.sauce && name(pick.sauce, t),
    ...pick.choices.map((c) => [c.intensity === 'LIGHT' ? t('light', 'خفيف') : c.intensity === 'EXTRA' ? t('extra', 'زيادة') : '', name(c.key, t), c.portion === 'LEFT' ? t('(left half)', '(النصف الأيسر)') : c.portion === 'RIGHT' ? t('(right half)', '(النصف الأيمن)') : ''].filter(Boolean).join(' ')),
    ...pick.removed.map((k) => t('no ', 'بدون ') + name(k, t)),
  ].filter(Boolean).join(t(', ', '، '))
}
