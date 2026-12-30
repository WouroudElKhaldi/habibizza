import { describe, expect, it } from 'vitest'
import { clockOf, overlap, spanOf } from '../../apps/dashboard/src/office/hours'

describe('opening hours', () => {
  it('closing at midnight or later belongs to the next day', () => {
    expect(spanOf('11:00', '23:30')).toEqual({ opensMin: 660, closesMin: 1410 })
    expect(spanOf('18:00', '00:00')).toEqual({ opensMin: 1080, closesMin: 1440 })
    expect(spanOf('18:00', '02:00')).toEqual({ opensMin: 1080, closesMin: 1560 })
    expect(spanOf('', '02:00')).toBeNull()
  })
  it('shows a time after midnight as the clock does', () => { expect([clockOf(1560), clockOf(1440), clockOf(545)]).toEqual(['02:00', '00:00', '09:05']) })
  it('finds times that overlap, also from Saturday night into Sunday', () => {
    expect(overlap([{ dayOfWeek: 1, opensMin: 600, closesMin: 900 }, { dayOfWeek: 1, opensMin: 1080, closesMin: 1560 }])).toBe(false)
    expect(overlap([{ dayOfWeek: 1, opensMin: 1080, closesMin: 1560 }, { dayOfWeek: 2, opensMin: 60, closesMin: 600 }])).toBe(true)
    expect(overlap([{ dayOfWeek: 6, opensMin: 1080, closesMin: 1560 }, { dayOfWeek: 0, opensMin: 60, closesMin: 600 }])).toBe(true)
    expect(overlap([])).toBe(false)
  })
})
