import { describe, expect, it } from 'vitest'
import { branchFor as screenBranchFor, viewOf } from '../../../../packages/fixtures/src/branches.ts'
import type { Address } from '../../../../packages/fixtures/src/types.ts'
import { withBranches } from '../../../../packages/fixtures/src/world.ts'
import { branchFor, distanceKm, hasHours, isOpen, nextOpening, slots, type BranchFacts, type Hours } from '../../src/modules/branches/branches.rules.ts'
import { dice } from './random.ts'
import { screens } from './screens.ts'

const everyDay = (opensMin: number, closesMin: number): Hours[] => Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, opensMin, closesMin }))
const branch = (more: Partial<BranchFacts> = {}): BranchFacts => ({ id: 'beirut', isActive: true, isPaused: false, acceptsDelivery: true, deliveryKm: 6, latitude: 33.8975, longitude: 35.523, timezone: 'Asia/Beirut', hours: everyDay(11 * 60, 26 * 60), specialDays: [], ...more })
const at = (iso: string) => new Date(iso)

describe('open, 11:00 to 02:00 in Beirut', () => {
  // In January Beirut is two hours ahead of UTC. 10 January 2027 is a Sunday.
  it.each([
    ['10:59', '2027-01-10T08:59:00Z', false], ['11:00', '2027-01-10T09:00:00Z', true], ['23:59', '2027-01-10T21:59:00Z', true],
    ['00:30, still the day before', '2027-01-10T22:30:00Z', true], ['01:59', '2027-01-10T23:59:00Z', true], ['02:00', '2027-01-11T00:00:00Z', false],
  ])('%s', (_, iso, open) => { expect(isOpen(branch(), at(iso))).toBe(open) })

  it('Saturday night belongs to Saturday', () => {
    const b = branch({ hours: [{ dayOfWeek: 6, opensMin: 18 * 60, closesMin: 27 * 60 }] })
    expect(isOpen(b, at('2027-01-10T00:30:00Z'))).toBe(true) // Sunday 02:30
    expect(isOpen(b, at('2027-01-09T00:30:00Z'))).toBe(false) // Saturday 02:30
    expect(nextOpening(b, at('2027-01-10T01:00:00Z'))).toEqual(at('2027-01-16T16:00:00Z'))
  })
  it('a break in the afternoon', () => {
    const b = branch({ hours: [...everyDay(18 * 60, 23 * 60), ...everyDay(11 * 60, 15 * 60)] })
    expect(['12:00', '14:00', '17:00'].map((t) => isOpen(b, at(`2027-01-10T${t}:00Z`)))).toEqual([true, false, true])
    expect(nextOpening(b, at('2027-01-10T14:00:00Z'))).toEqual(at('2027-01-10T16:00:00Z'))
  })
  it('a holiday, and other hours on one day', () => {
    const b = branch({ specialDays: [{ date: '2027-01-10', isClosed: true, opensMin: null, closesMin: null }, { date: '2027-01-11', isClosed: false, opensMin: 17 * 60, closesMin: 20 * 60 }] })
    expect(isOpen(b, at('2027-01-09T23:30:00Z'))).toBe(true) // Sunday 01:30: the night of Saturday
    expect(isOpen(b, at('2027-01-10T18:00:00Z'))).toBe(false)
    expect(nextOpening(b, at('2027-01-10T18:00:00Z'))).toEqual(at('2027-01-11T15:00:00Z'))
    expect(isOpen(b, at('2027-01-11T10:00:00Z'))).toBe(false)
  })
  it('paused, hidden, without hours', () => {
    const t = at('2027-01-10T12:00:00Z')
    expect([branch(), branch({ isPaused: true }), branch({ isActive: false }), branch({ hours: [] })].map((b) => isOpen(b, t))).toEqual([true, false, false, false])
    expect([branch(), branch({ isPaused: true }), branch({ isActive: false }), branch({ hours: [] })].map((b) => nextOpening(b, at('2027-01-10T08:00:00Z')))).toEqual([at('2027-01-10T09:00:00Z'), null, null, null])
    expect(hasHours(branch({ isPaused: true }), t)).toBe(true)
  })
})

describe('the nights when clocks change', () => {
  // Beirut 2027: on 28 March 00:00 becomes 01:00, on 31 October 00:00 becomes 23:00 again.
  const evening = branch({ hours: everyDay(11 * 60, 24 * 60) })
  it('24:00 that never comes is the moment of the change', () => { expect(['21:59', '22:00'].map((t) => isOpen(evening, at(`2027-03-27T${t}:00Z`)))).toEqual([true, false]) })
  it('the clock on the wall counts, not the hours that passed', () => {
    expect(nextOpening(evening, at('2027-03-28T05:00:00Z'))).toEqual(at('2027-03-28T08:00:00Z')) // 11:00 is one hour earlier in UTC from now on
    expect(nextOpening(evening, at('2027-10-31T05:00:00Z'))).toEqual(at('2027-10-31T09:00:00Z'))
  })
  it('an hour that comes twice is open twice', () => { expect(['20:30', '21:30', '21:59', '22:00'].map((t) => isOpen(evening, at(`2027-10-30T${t}:00Z`)))).toEqual([true, true, true, false]) })
  it('open day and night has no gap in a whole year', () => {
    const b = branch({ hours: everyDay(0, 1440) }), closed: string[] = []
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 30 * 60_000) if (!hasHours(b, new Date(t))) closed.push(new Date(t).toISOString())
    expect(closed).toEqual([])
  })
})

describe('times to order for', () => {
  const times = (more: Partial<BranchFacts>, now: string, prep = 20) => slots(branch(more), prep, at(now)).map((x) => x.startsAt.toISOString())
  it('after opening and after now, with time to cook, until closing', () => {
    const early = times({}, '2027-01-10T05:00:00Z'), late = times({}, '2027-01-10T12:07:00Z')
    expect(early[0]).toBe('2027-01-10T09:30:00.000Z') // opens 11:00, 20 minutes to make it: 11:30
    expect(late[0]).toBe('2027-01-10T12:30:00.000Z')
    expect(early).toContain('2027-01-10T23:45:00.000Z') // the last one ends at 02:00
    expect(early).not.toContain('2027-01-11T00:00:00.000Z')
    expect(early.at(-1)?.slice(0, 10)).toBe('2027-01-16')
  })
  it('hours that overlap give each time once, a pause is for now only, a hidden branch has none', () => {
    const all = times({ hours: [...everyDay(600, 900), ...everyDay(700, 1000)], isPaused: true }, '2027-01-10T05:00:00Z')
    expect(new Set(all).size).toBe(all.length)
    expect(all).toEqual(all.toSorted())
    expect(all.length).toBeGreaterThan(100)
    expect(times({ isActive: false }, '2027-01-10T05:00:00Z')).toEqual([])
  })
})

it('5,000 random moments: it opens exactly when it says', () => {
  const d = dice(59), wrong: string[] = []
  for (let n = 0; n < 5000; n++) {
    const hours = Array.from({ length: d.int(1, 5) }, () => { const opensMin = d.int(0, 1439); return { dayOfWeek: d.int(0, 6), opensMin, closesMin: opensMin + d.int(1, 1440) } })
    const b = branch({ hours, timezone: d.one(['Asia/Beirut', 'Europe/Berlin', 'Asia/Dubai', 'America/New_York', 'Asia/Kathmandu']) }), now = new Date(Date.UTC(2027, 0, 1) + d.int(0, 525_000) * 60_000), next = nextOpening(b, now)
    if (hasHours(b, now) ? next !== null : !next || next <= now || !hasHours(b, next) || hasHours(b, new Date(next.getTime() - 60_000))) wrong.push(`${n}: ${now.toISOString()} ${b.timezone} ${JSON.stringify(hours)}`)
  }
  expect(wrong.slice(0, 3)).toEqual([])
})

describe('which branch brings it', () => {
  const all = withBranches(screens(), 0)
  const three = all.branches.map((b) => { const s = viewOf(all, b.id).settings; return branch({ id: b.id, latitude: s.latitude, longitude: s.longitude, deliveryKm: s.deliveryKm }) })
  it('the nearest that reaches the place, the same as on the screens, for 10,000 places', () => {
    const d = dice(61), wrong: unknown[] = [], seen = new Set<string | undefined>()
    for (let n = 0; n < 10_000; n++) {
      const near = d.one(three), to = { latitude: near.latitude + d.int(-900, 900) / 10_000, longitude: near.longitude + d.int(-900, 900) / 10_000 }, here = branchFor(three, to)?.id
      seen.add(here)
      if (here !== screenBranchFor(all, to as Address)) wrong.push(to)
    }
    expect(wrong.slice(0, 3)).toEqual([])
    expect(seen).toEqual(new Set([...three.map((b) => b.id), undefined]))
  })
  it('not a hidden one, not one without delivery, and the nearer of two', () => {
    const near = branch({ id: 'near' }), far = branch({ id: 'far', latitude: 33.92, deliveryKm: 10 }), door = { latitude: 33.898, longitude: 35.523 }
    expect(branchFor([far, near], door)?.id).toBe('near')
    expect(branchFor([far, { ...near, isActive: false }], door)?.id).toBe('far')
    expect(branchFor([far, { ...near, acceptsDelivery: false }], door)?.id).toBe('far')
    expect(branchFor([], door)).toBeUndefined()
    expect(branchFor([{ ...near, deliveryKm: 0.5 }], { latitude: 34.4, longitude: 35.8 })).toBeUndefined()
  })
  it('Beirut to Tripoli is about 66 km', () => { expect(distanceKm({ latitude: 33.8975, longitude: 35.523 }, { latitude: 34.4356, longitude: 35.8362 })).toBeCloseTo(66.4, 0) })
})
