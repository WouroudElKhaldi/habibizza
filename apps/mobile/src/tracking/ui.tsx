import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import type { Lang } from '@hbz/shared'
import { tokens, type ColorToken, type TypeToken } from '@hbz/tokens'
import { ms, timing } from '../motion'
import { said } from '../ui/said'
import { useScale } from '../ui/theme'

export const C = tokens.color
export const X = tokens.space
export function textStyle(type: TypeToken, lang: Lang, color: ColorToken = 'nightText', k = 1): TextStyle {
  const [fontSize, lineHeight, weight, family] = tokens.type[type]
  const fontFamily = lang === 'ar' ? (weight >= 700 ? 'PlexArabic-700' : 'PlexArabic-400') : family === 'mono' ? (weight >= 700 ? 'Mono-700' : 'Mono-400') : `Jakarta-${weight}`
  return { fontSize: fontSize * k, lineHeight: Math.round(lineHeight * k * (lang === 'ar' ? 1.15 : 1)), fontFamily, color: C[color], writingDirection: lang === 'ar' ? 'rtl' : 'ltr' }
}
export function Txt({ type = 'body', lang, color, style, ...rest }: TextProps & { type?: TypeToken; lang: Lang; color?: ColorToken; style?: StyleProp<TextStyle> }) {
  const k = useScale()
  return <Text {...rest} style={[textStyle(type, lang, color, k), style]} />
}
export function Button({ label, onPress, lang, kind = 'light', disabled, style }: { label: string; onPress: () => void; lang: Lang; kind?: 'light' | 'main' | 'ghost'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const down = useSharedValue(0)
  const press = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * 0.03 }], opacity: 1 - down.value * 0.1 }))
  const look = { light: [C.onBrand, 'text'], main: [C.tomato, 'onTomato'], ghost: ['transparent', 'nightText'] } as const
  const [backgroundColor, color] = look[kind]
  return (
    <Animated.View style={[press, disabled && s.off, style]}>
      <Pressable accessibilityRole="button" {...said('button', { disabled })} disabled={disabled} onPress={onPress}
        onPressIn={() => { down.value = timing(1, ms.instant) }} onPressOut={() => { down.value = timing(0, ms.instant) }}
        style={[s.button, { backgroundColor }, kind === 'ghost' && s.ghost]}>
        <Txt type="label" lang={lang} color={color}>{label}</Txt>
      </Pressable>
    </Animated.View>
  )
}
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>
const s = StyleSheet.create({
  button: { minHeight: tokens.size.button, borderRadius: tokens.radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: X.x6 },
  ghost: { borderWidth: 1, borderColor: C.nightBorder }, off: { opacity: 0.45 },
  card: { backgroundColor: C.nightSurface, borderColor: C.nightBorder, borderWidth: 1, borderRadius: tokens.radius.lg, padding: X.x4, gap: X.x3 },
})
