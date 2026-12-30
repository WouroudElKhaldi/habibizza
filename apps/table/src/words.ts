import { ingredient, type Bill, type Method, type Pick, type Product, type World } from '@hbz/fixtures'
import type { T, Text } from '@hbz/shared'

const name = (k: string, t: T) => t(ingredient(k).name, ingredient(k).nameAr)
export const methodName: Record<Method, Text> = { WHISH: ['Whish', 'ويش'], WHISH_QR: ['Our Whish QR code', 'رمز ويش الخاص بنا'], CASH_AT_TABLE: ['Cash to the waiter', 'نقدًا للنادل'], CASH_ON_DELIVERY: ['Cash', 'نقدًا'], CASH_ON_PICKUP: ['Cash', 'نقدًا'] }
const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
/** Minutes from midnight, the server's when there are any. */
const today = (w: World): [number, number][] => (w.hours?.today ?? [[w.settings.openHour * 60, w.settings.closeHour * 60]])
export const openAllDay = (w: World) => today(w).some(([a, b]) => b - a >= 1440)
export const hoursOf = (w: World): [string, string][] => today(w).filter(([a, b]) => b > a && b - a < 1440).map(([a, b]) => [clock(a), clock(b)])
/** Only when it opens again today by itself: not for a branch that was paused or closed by hand. */
export function opensAt(w: World, t: T, now = new Date()) {
  if (w.settings.paused || w.branches.find((b) => b.id === w.branch)?.active === false) return ''
  const next = hoursOf(w).find(([from]) => from > clock(now.getHours() * 60 + now.getMinutes()))
  return next ? t(` We open at ${next[0]}.`, ` نفتح الساعة ${next[0]}.`) : ''
}
/** What is already inside the prices of the dishes on the bill. */
export const inPrices = ({ totals: q, adjustedMinor = 0 }: Bill, t: T) => ([[t('Discount', 'خصم'), q.discountMinor], [t('Taken off', 'خصم من المطعم'), adjustedMinor], [t('Service', 'خدمة'), q.serviceChargeMinor], [t('Tax', 'ضريبة'), q.taxMinor], [t('Tax included', 'الضريبة مشمولة'), q.taxMinor ? 0 : q.taxIncludedMinor]] as [string, number][]).filter(([, n]) => n > 0)
/** One readable line of everything that differs from the menu. */
export function pickWords(p: Product, pick: Pick, t: T, tx: (x: Text) => string) {
  const v = p.variants.length > 1 ? p.variants.find((x) => x.code === pick.size) : undefined
  return [
    v && tx(v.name), pick.crust && name(pick.crust, t), pick.sauce && name(pick.sauce, t),
    ...pick.choices.map((c) => [c.intensity === 'LIGHT' ? t('light', 'خفيف') : c.intensity === 'EXTRA' ? t('extra', 'مضاعف') : '', name(c.key, t), c.portion === 'LEFT' ? t('(left half)', '(النصف الأيسر)') : c.portion === 'RIGHT' ? t('(right half)', '(النصف الأيمن)') : ''].filter(Boolean).join(' ')),
    ...pick.removed.map((k) => t('no ', 'بدون ') + name(k, t)),
  ].filter(Boolean).join(t(', ', '، '))
}
