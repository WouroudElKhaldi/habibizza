import { describe, expect, it } from 'vitest'
import { colorsOf, contrast, contrastPairs, tokens, unreadable } from '@hbz/tokens'
import { evening, refusal, run, staffWith } from './help'

describe('token contrast', () => {
  it('measures like WCAG does', () => { expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5); expect(contrast('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2) })
  describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
    const c = colorsOf({}, theme)
    it.each(contrastPairs)('%s on %s reaches %s:1', (text, on, min) => expect(contrast(c[text], c[on])).toBeGreaterThanOrEqual(min))
  })
  it('a brand colour chosen by the owner stays readable as words on a dark screen', () => {
    const c = colorsOf({ brand: '#5A1F4D', tomato: '#0F5C8A', bg: '#FFFFFF' }, 'dark')
    expect(c.brand).toBe('#5A1F4D'); expect(c.bg).toBe(tokens.dark.bg)
    for (const [ink, on] of [['brandInk', 'bg'], ['brandInk', 'surface'], ['brandInk', 'peach'], ['tomatoInk', 'surface']] as const) expect(contrast(c[ink], c[on])).toBeGreaterThanOrEqual(4.5)
  })
  it('the look we start with can be read in both themes', () => expect(unreadable({})).toEqual([]))
  it.each(tokens.guest)('a letter on guest colour %s can be read', (c) => expect(contrast(tokens.color.onBrand, c)).toBeGreaterThanOrEqual(4.5))
  it('no text is smaller than 13', () => { for (const [name, t] of Object.entries(tokens.type)) expect(t[0], name).toBeGreaterThanOrEqual(13) })
  it('AC: a look that cannot be read is not published', () => {
    const w = evening(), by = staffWith(w, 'owner').id, look = structuredClone(w.look.draft)
    look.tokens.tomato = '#FFD0D0'
    expect(refusal(run(w, { type: 'look.draft', by, look }), { type: 'look.publish', by })).toBe('CONTRAST_TOO_LOW')
    expect(refusal(w, { type: 'look.publish', by })).toBe('ACCEPTED')
  })
})
