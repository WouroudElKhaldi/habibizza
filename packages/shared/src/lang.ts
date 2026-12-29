export type Lang = 'en' | 'ar'
/** English and Arabic are always written together, so a text can never be missing in one of them. */
export type Text = readonly [en: string, ar: string]
export const pick = (lang: Lang, text: Text) => text[lang === 'ar' ? 1 : 0]
export const translator = (lang: Lang) => (en: string, ar: string) => (lang === 'ar' ? ar : en)
export type T = ReturnType<typeof translator>
export const dirOf = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')

/** Search: أ إ آ ا are equal, ة is ه, ى is ي, diacritics and case are ignored. */
export function normalize(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
/** Forgiving match: every typed word starts a word, sits inside one, or is one letter away from one; two letters for long words ("margarita"). */
export function matches(query: string, ...fields: string[]) {
  const q = normalize(query)
  if (!q) return true
  const words = normalize(fields.join(' ')).split(' ')
  return q.split(' ').every((w) => words.some((x) => x.includes(w) || (w.length >= 4 && near(w, x.slice(0, w.length + 1), w.length >= 8 ? 2 : 1))))
}
function near(a: string, b: string, wrong: number) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min((next[j - 1] ?? 0) + 1, (row[j] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return Math.min(...row) <= wrong
}
