import type { Lang, Text } from './api'
const locale = (lang: Lang) => (lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB')
export const clock = (at: number, lang: Lang) => new Intl.DateTimeFormat(locale(lang), { hour: '2-digit', minute: '2-digit', hour12: false }).format(at)
export const dayClock = (at: number, lang: Lang) => new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(at)
export const minutesSince = (at: number, now: number) => Math.max(0, Math.floor((now - at) / 60_000))
/** Arabic counts: one and two are words of their own, 3 to 10 take the plural, then the singular again. */
export const counted = (n: number, [one, two, few, many]: readonly [one: string, two: string, few: string, many: string]) => { const last = n % 100; return n === 1 ? one : n === 2 ? two : `${n} ${last >= 3 && last <= 10 ? few : many}` }
export const people = ['شخص واحد', 'شخصان', 'أشخاص', 'شخصًا'] as const, guests = ['ضيف واحد', 'ضيفان', 'ضيوف', 'ضيفًا'] as const, seats = ['مقعد واحد', 'مقعدان', 'مقاعد', 'مقعدًا'] as const
/** 4:05 for countdowns. */
export const countdown = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const isToday = (at: number, now: number) => new Date(at).toDateString() === new Date(now).toDateString()
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
/** "12.50" or "12" typed by a person → 1250. Empty or wrong → null. */
export function toMinor(s: string, digits = 2) {
  const clean = s.trim().replace(/,/g, '')
  if (!/^\d+(\.\d*)?$/.test(clean)) return null
  return Math.round(Number(clean) * 10 ** digits)
}
/** Payment names are stored in English ("Table 7 · Sara", "Order 1086"). */
export const payName = (label: string): Text => [label, label.replace(/^Tip · order /, 'إكرامية · طلب ').replace(/^Order /, 'طلب ').replace(/^Table /, 'طاولة ')]
