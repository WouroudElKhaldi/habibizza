import type { Hours } from '@hbz/fixtures'

const DAY = 1440, WEEK = 7 * DAY
/** Minutes from midnight as the clock shows them: 1500 is one o'clock in the next night. */
export const clockOf = (min: number) => `${String(Math.floor((min % DAY) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const minutesOf = (clock: string) => { const [h, m] = clock.split(':').map(Number); return h === undefined || m === undefined || Number.isNaN(h + m) ? null : h * 60 + m }
/** From two clock times. Closing at or before the opening means the next day. */
export function spanOf(from: string, to: string): { opensMin: number; closesMin: number } | null {
  const a = minutesOf(from), b = minutesOf(to)
  return a === null || b === null ? null : { opensMin: a, closesMin: b <= a ? b + DAY : b }
}
/** Two times on one evening, also when the first one runs into the next morning. The week is a circle. */
export function overlap(week: readonly Hours[]): boolean {
  const spans = week.map((h) => ({ from: h.dayOfWeek * DAY + h.opensMin, to: h.dayOfWeek * DAY + h.closesMin })).sort((a, b) => a.from - b.from), first = spans[0]
  return !!first && spans.some((s, i) => s.to > (spans[i + 1]?.from ?? first.from + WEEK))
}
