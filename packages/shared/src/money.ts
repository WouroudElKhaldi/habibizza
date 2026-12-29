import type { Lang } from './lang'

/** Smallest unit per currency. Add a line here when Habibizza opens in another country. */
export const currencies: Record<string, { digits: number; symbol: string; symbolAr: string }> = {
  USD: { digits: 2, symbol: '$', symbolAr: '$' },
  LBP: { digits: 0, symbol: 'LBP ', symbolAr: 'ل.ل ' },
  EUR: { digits: 2, symbol: '€', symbolAr: '€' },
  AED: { digits: 2, symbol: 'AED ', symbolAr: 'د.إ ' },
  SAR: { digits: 2, symbol: 'SAR ', symbolAr: 'ر.س ' },
}

/** The only place money becomes text. Takes whole minor units. */
export function formatMoney(minor: number, currency = 'USD', lang: Lang = 'en') {
  const c = currencies[currency] ?? { digits: 2, symbol: currency + ' ', symbolAr: currency + ' ' }
  const sign = minor < 0 ? '−' : ''
  const abs = Math.abs(minor)
  const unit = 10 ** c.digits
  const whole = String(Math.floor(abs / unit)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const rest = c.digits ? '.' + String(abs % unit).padStart(c.digits, '0') : ''
  return `${sign}${lang === 'ar' ? c.symbolAr : c.symbol}${whole}${rest}`
}

/** The same inside a sentence. Without the two marks an Arabic sentence turns $3.00 into 3.00$. */
export const moneyInText = (minor: number, currency: string, lang: Lang, sign = '') => (lang === 'ar' ? `\u2066${sign}${formatMoney(minor, currency, lang)}\u2069` : sign + formatMoney(minor, currency, lang))

/** USD cents to pounds, rounded to the nearest 1,000 as the notes allow. */
export const toLbp = (usdMinor: number, rate: number) => Math.round((usdMinor * rate) / 100 / 1000) * 1000
export const lbpToUsd = (lbp: number, rate: number) => Math.floor((lbp * 100) / rate)

/** Splits a whole amount by weight so the parts always add up (largest remainder; ties to the first). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0) return weights.map((_, i) => (i === 0 ? total : 0))
  // Whole numbers all the way: with fractions an exact tie could give the extra cent to the wrong person.
  const parts = weights.map((w) => (total * w - ((total * w) % sum)) / sum)
  let left = total - parts.reduce((a, b) => a + b, 0)
  const order = weights.map((w, i) => ({ i, rest: (total * w) % sum })).sort((a, b) => b.rest - a.rest || a.i - b.i)
  for (const o of order) { if (left <= 0) break; parts[o.i] = (parts[o.i] ?? 0) + 1; left-- }
  return parts
}
/** Equal parts: the first person takes the extra cent (BR-43). */
export const splitEqually = (total: number, people: number) => allocate(total, Array.from({ length: people }, () => 1))
