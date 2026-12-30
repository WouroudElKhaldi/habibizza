import { expect, test } from 'vitest'
import type { World } from '@hbz/fixtures'
import { hoursOf, openAllDay, opensAt } from '../../apps/table/src/words'
import { blank } from './help'

const en = (a: string) => a, at = (h: number, m = 0) => new Date(2026, 5, 12, h, m)
const w = (s: Partial<World['settings']>, more: Partial<World> = {}): World => { const b = blank(); return { ...b, ...more, settings: { ...b.settings, ...s } } }
test('before it opens the time is said, after it has closed it is not', () => { const x = w({ openHour: 11, closeHour: 23 }); expect(opensAt(x, en, at(9))).toBe(' We open at 11:00.'); expect(opensAt(x, en, at(23, 30))).toBe('') })
test('a pause has no time', () => expect(opensAt(w({ openHour: 11, closeHour: 23, paused: true }), en, at(9))).toBe(''))
test('the hours of the server win, also two times a day and after midnight', () => {
  const x = w({ openHour: 11, closeHour: 23 }, { hours: { openNow: false, today: [[690, 900], [1080, 1500]], everyDay: false } })
  expect(hoursOf(x)).toEqual([['11:30', '15:00'], ['18:00', '01:00']])
  expect(opensAt(x, en, at(16))).toBe(' We open at 18:00.')
})
test('open all day, and closed today', () => {
  const all = w({ openHour: 0, closeHour: 24 }), none = w({}, { hours: { openNow: false, today: [], everyDay: false } })
  expect([hoursOf(all), openAllDay(all)]).toEqual([[], true])
  expect([hoursOf(none), openAllDay(none)]).toEqual([[], false])
})
