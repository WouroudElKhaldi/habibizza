import { useMemo, type ReactNode } from 'react'
import { Platform, StyleSheet, Text, useColorScheme, type StyleProp, type TextProps, type TextStyle } from 'react-native'
import { colorsOf, tokens, type ColorToken, type Theme, type TypeToken } from '@hbz/tokens'
import type { Text as Words } from '@hbz/shared'
import { useApp } from '../state/app'

export const { space: sp, radius: rad, size: sz, icon: ic } = tokens
export type Colors = Record<ColorToken, string>
/** Light or dark: what the person chose, otherwise what the phone uses. */
export function useTheme(): Theme {
  const device = useColorScheme(), { theme } = useApp().me
  return theme !== 'system' ? theme : device === 'dark' ? 'dark' : 'light'
}
/** Brand colours come from the published look; everything else from the tokens. */
export function useColors(): Colors {
  const look = useApp().world.look.live.tokens, theme = useTheme()
  return useMemo(() => colorsOf(look, theme), [look, theme])
}
/** Boxes with a fixed size grow with the words inside them. */
export const useScale = () => (useApp().me.bigText ? 1.3 : 1)
export function useText() {
  const { me, lang } = useApp()
  return useMemo(() => (v: TypeToken, weight?: 400 | 500 | 700 | 800): TextStyle => {
    const [size, line, w, face] = tokens.type[v]
    const use = weight ?? w, ar = lang === 'ar', k = me.bigText ? 1.3 : 1
    const family = face === 'mono' ? (use >= 700 ? 'Mono-700' : 'Mono-400') : ar ? (use >= 700 ? 'PlexArabic-700' : 'PlexArabic-400') : `Jakarta-${use}`
    // Arabic needs more line height and never negative spacing.
    return { /* An Arabic word in an English sentence has its own letters too. */ fontFamily: Platform.OS === 'web' && !ar && face !== 'mono' ? `${family}, PlexArabic-${use >= 700 ? 700 : 400}` : family, fontSize: size * k, lineHeight: Math.round(line * k * (ar ? 1.15 : 1)), letterSpacing: !ar && size >= 24 ? -0.02 * size : 0 }
  }, [lang, me.bigText])
}
type TxtProps = Omit<TextProps, 'style'> & { v?: TypeToken; c?: ColorToken; w?: 400 | 500 | 700 | 800; style?: StyleProp<TextStyle>; children?: ReactNode; words?: Words }
export function Txt({ v = 'body', c = 'text', w, style, words, children, ...rest }: TxtProps) {
  const colors = useColors(), type = useText(), { lang } = useApp()
  return <Text {...rest} maxFontSizeMultiplier={2} style={[type(v, w), { color: colors[c], /* lint-ok: Android has no start */ textAlign: Platform.OS === 'web' ? ('start' as 'auto') : lang === 'ar' && Platform.OS === 'android' ? 'right' : 'auto' }, style]}>{words ? words[lang === 'ar' ? 1 : 0] : children}</Text>
}
const web = <X,>(v: X) => (Platform.OS === 'web' ? v : ({} as X))
export const shadow = {
  card: { shadowColor: tokens.color.text, shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  sheet: { shadowColor: tokens.color.text, shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: -sp.x1 }, elevation: 12 },
} as const
export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' }, between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, fill: { flex: 1 }, center: { alignItems: 'center', justifyContent: 'center' }, wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  abs: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }, noSelect: web({ userSelect: 'none' }) as object,
})
