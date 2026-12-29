export { tokens } from './tokens.gen.ts'
// With its ending, because the server loads this file with Node, without a build step.
import { tokens } from './tokens.gen.ts'

export type ColorToken = keyof typeof tokens.color
export type TypeToken = keyof typeof tokens.type

/** mass 1: stiffness = (2π / response)², damping = 4π × ratio / response (motion-system.md) */
export function springOf(s: { response: number; damping: number }) {
  return { mass: 1, stiffness: (2 * Math.PI / s.response) ** 2, damping: (4 * Math.PI * s.damping) / s.response }
}

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

/** Every pair the design relies on, with its WCAG AA minimum. The Looks page uses the same list. */
export const contrastPairs: [ColorToken, ColorToken, number][] = [
  ['text', 'bg', 4.5], ['textMuted', 'bg', 4.5], ['textMuted', 'surface', 4.5], ['textMuted', 'peach', 4.5], ['text', 'surface', 4.5], ['text', 'surfaceRaised', 4.5], ['text', 'peach', 4.5],
  ['brandInk', 'bg', 4.5], ['brandInk', 'surface', 4.5], ['brandInk', 'peach', 4.5], ['tomatoInk', 'bg', 4.5], ['tomatoInk', 'surface', 4.5], ['star', 'surface', 4.5],
  ['onBrand', 'brand', 4.5], ['onBrand', 'brandTrack', 4.5], ['onBrandMuted', 'brand', 4.5], ['gold', 'brand', 3], ['onTomato', 'tomato', 4.5],
  ['onGold', 'gold', 4.5], ['onEmber', 'ember', 4.5], ['ember', 'nightBg', 4.5], ['nightText', 'nightBg', 4.5], ['nightTextMuted', 'nightBg', 4.5], ['nightTextMuted', 'nightRaised', 4.5],
  ['onHalal', 'halal', 4.5], ['onNonHalal', 'nonHalal', 4.5], ['halal', 'surface', 4.5], ['nonHalal', 'surface', 4.5], ['onSuccess', 'success', 4.5],
  ['danger', 'bg', 4.5], ['danger', 'surface', 4.5], ['success', 'surface', 4.5], ['danger', 'dangerSoft', 4.5], ['onDanger', 'danger', 4.5], ['warning', 'bg', 4.5], ['warning', 'warningSoft', 4.5], ['info', 'bg', 4.5], ['info', 'infoSoft', 4.5],
]

export type Theme = 'light' | 'dark'
/** What a person chose. SYSTEM follows the phone or computer. */
export type ThemeChoice = 'system' | Theme
type LookColors = Partial<Record<ColorToken, string>>
const mix = (a: string, b: string, n: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - n) + parseInt(b.slice(i, i + 2), 16) * n).toString(16).padStart(2, '0')).join('').toUpperCase()
/** The same hue, made lighter until it can be read on every dark surface. */
const inkOnDark = (hex: string) => { for (let n = 0; n < 1; n += 0.05) { const c = mix(hex, '#FFFFFF', n); if (contrast(c, tokens.dark.peach) >= 4.6 && contrast(c, tokens.dark.surface) >= 4.6) return c } return '#FFFFFF' }
/**
 * All colours of a published look, for a light or a dark screen.
 * brand and tomato are areas; brandInk and tomatoInk are the same colours as words, icons and lines on the page.
 * On a dark screen the page and card colours are ours: a light page colour chosen by the owner would not be dark.
 */
export function colorsOf(look: LookColors, theme: Theme): Record<ColorToken, string> {
  if (theme === 'light') return { ...tokens.color, ...look, brandInk: look.brand ?? tokens.color.brandInk, tomatoInk: look.tomato ?? tokens.color.tomatoInk }
  const out: Record<ColorToken, string> = { ...tokens.color, ...tokens.dark }
  for (const k of ['brand', 'tomato', 'ember'] as const) { const v = look[k]; if (v && v.toUpperCase() !== tokens.color[k]) out[k] = v }
  if (out.brand !== tokens.dark.brand) out.brandInk = inkOnDark(out.brand)
  if (out.tomato !== tokens.dark.tomato) out.tomatoInk = inkOnDark(out.tomato)
  return out
}
export type Unreadable = { front: ColorToken; back: ColorToken; ratio: number; needed: number; theme: Theme }
/** What nobody could read in this look, on a light or a dark screen. Such a look is not published. */
export const unreadable = (look: LookColors): Unreadable[] => (['light', 'dark'] as const).flatMap((theme) => {
  const c = colorsOf(look, theme)
  return contrastPairs.flatMap(([front, back, needed]) => { const ratio = contrast(c[front], c[back]); return ratio < needed ? [{ front, back, ratio: Math.round(ratio * 100) / 100, needed, theme }] : [] })
})
