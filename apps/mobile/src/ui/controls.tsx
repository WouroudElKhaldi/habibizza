import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, TextInput, View, type AccessibilityRole, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import type { ColorToken } from '@hbz/tokens'
import { formatMoney, halalLabel, halalShort, type Halal } from '@hbz/shared'
import { haptic, ms, RollingPrice, timing, useTimedValue } from '../motion'
import { useApp } from '../state/app'
import { Icon, type IconName } from './Icon'
import { said } from './said'
import { ic, rad, s, sp, sz, Txt, useColors, useScale, useText } from './theme'

type PressProps = { onPress?: () => void; onLongPress?: () => void; disabled?: boolean; label?: string; role?: AccessibilityRole; selected?: boolean; checked?: boolean; hint?: string; style?: StyleProp<ViewStyle>; children?: ReactNode; quiet?: boolean }
/** The ring is for people who move with a keyboard, not for every tap. */
const byKeyboard = (e: { target: unknown }) => Platform.OS !== 'web' || !!(e.target as { matches?: (q: string) => boolean }).matches?.(':focus-visible')
/** The browser's own ring; Press draws one that follows its shape. */
const noRing = { outlineStyle: 'none' } as unknown as ViewStyle
/** A12: everything that can be pressed answers with the same small dip. */
export function Press({ onPress, onLongPress, disabled, label, role = 'button', selected, checked, hint, style, children, quiet }: PressProps) {
  const down = useSharedValue(0)
  const [focus, setFocus] = useState(false)
  const c = useColors()
  const dip = useAnimatedStyle(() => ({ transform: [{ scale: 1 - down.value * 0.03 }] }))
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint} {...said(role, { selected, checked, disabled })} disabled={disabled}
      onPress={() => { if (!quiet) haptic('light'); onPress?.() }} onLongPress={onLongPress} onPressIn={() => { down.value = timing(1, ms.instant) }} onPressOut={() => { down.value = timing(0, ms.instant) }}
      onFocus={(e) => setFocus(byKeyboard(e))} onBlur={() => setFocus(false)} style={Platform.OS === 'web' ? noRing : undefined}>
      <Animated.View style={[style, dip, disabled && { opacity: 0.4 }, focus && { outlineWidth: 2, outlineColor: c.brandInk, outlineStyle: 'solid', outlineOffset: 2 }]}>{children}</Animated.View>
    </Pressable>
  )
}

type Kind = 'primary' | 'dark' | 'quiet' | 'danger' | 'cream'
export function Button({ title, onPress, kind = 'primary', icon, price, loading, disabled, hint, label = title, style }: { title: string; /** For a screen reader, when the title alone does not say which one. */ label?: string; onPress?: () => void; kind?: Kind; icon?: IconName; price?: number; loading?: boolean; disabled?: boolean; hint?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors(), type = useText(), k = useScale(), { lang, world } = useApp()
  const look: Record<Kind, [ColorToken | null, ColorToken]> = { primary: ['tomato', 'onTomato'], dark: ['brand', 'onBrand'], quiet: [null, 'brandInk'], danger: ['danger', 'onDanger'], cream: ['onBrand', 'brand'] }
  const [bg, fg] = look[kind]
  return (
    <Press onPress={onPress} disabled={disabled || loading} hint={hint} label={price === undefined ? label : `${label}, ${formatMoney(price, world.settings.currency, lang)}`} style={[s.row, { minHeight: sz.button, borderRadius: rad.full, paddingHorizontal: sp.x6, paddingVertical: sp.x2, gap: sp.x2, justifyContent: price === undefined ? 'center' : 'space-between', backgroundColor: bg ? c[bg] : 'transparent', borderWidth: bg ? 0 : 1.5, borderColor: c.border }, style]}>
      {loading ? <View style={[s.fill, s.center]}><ActivityIndicator color={c[fg]} /></View> : <>
        <View style={[s.row, { gap: sp.x2, flexShrink: 1 }]}>{icon && <Icon name={icon} color={c[fg]} />}<Txt v="label" c={fg} style={{ fontSize: 16 * k, flexShrink: 1, ...(price === undefined ? { textAlign: 'center' } : {}) }}>{title}</Txt></View>
        {price !== undefined && <RollingPrice text={formatMoney(price, world.settings.currency, lang)} style={[type('label', 800), { color: c[fg], fontSize: 17 * k }]} />}
      </>}
    </Press>
  )
}
export function IconButton({ name, label, onPress, tone = 'plain', size = sz.touch, badge }: { name: IconName; label: string; onPress?: () => void; tone?: 'plain' | 'filled' | 'dark'; size?: number; badge?: number }) {
  const c = useColors(), { rtl } = useApp()
  return (
    <Press onPress={onPress} label={label} style={[s.center, { width: size, height: size, borderRadius: rad.full, backgroundColor: tone === 'filled' ? c.peach : tone === 'dark' ? c.brandTrack : 'transparent' }]}>
      <Icon name={name} color={tone === 'dark' ? c.onBrand : c.text} rtl={rtl} />
      {!!badge && <View style={{ position: 'absolute', top: sp.x1, end: sp.x1, minWidth: sp.x5, height: sp.x5, borderRadius: rad.full, backgroundColor: c.tomato, paddingHorizontal: sp.x1, alignItems: 'center' }}><Txt v="caption" c="onTomato" w={700}>{badge}</Txt></View>}
    </Press>
  )
}

/** Halal is a calm green moon. Not halal is a solid dark plum label that says why. Not confirmed is only an outline. Never colour alone. */
export function HalalMark({ halal, size = 'full' }: { halal: Halal; size?: 'full' | 'short' }) {
  const c = useColors(), { lang } = useApp(), ok = halal.status === 'HALAL', open = !ok && !halal.because.length
  const ink = ok ? 'onHalal' : open ? 'nonHalal' : 'onNonHalal'
  const words = size === 'full' ? halalLabel(halal) : halalShort(halal)
  return (
    <View accessible accessibilityLabel={halalLabel(halal)[lang === 'ar' ? 1 : 0]} style={[s.row, { gap: sp.x1, alignSelf: 'flex-start', borderRadius: rad.full, paddingVertical: sp.x1, paddingHorizontal: sp.x3, borderWidth: 1.5, borderColor: ok ? c.halal : c.nonHalal, backgroundColor: ok ? c.halal : open ? c.surfaceRaised : c.nonHalal }]}>
      <Icon name={ok ? 'crescent' : open ? 'info' : 'warning'} size={14} stroke={2.4} color={c[ink]} /><Txt v="caption" w={700} c={ink} words={words} />
    </View>
  )
}
export function Price({ minor, v = 'price', c = 'text', roll = false, struck }: { minor: number; v?: 'price' | 'label' | 'body' | 'h2' | 'title'; c?: ColorToken; roll?: boolean; struck?: boolean }) {
  const colors = useColors(), type = useText(), { lang, world } = useApp(), text = formatMoney(minor, world.settings.currency, lang)
  if (roll) return <RollingPrice text={text} style={[type(v), { color: colors[c] }]} />
  return <Txt v={v} c={c} style={[{ fontVariant: ['tabular-nums'] }, struck && { textDecorationLine: 'line-through' }]}>{text}</Txt>
}
export function Pill({ title, icon, on, onPress, dark }: { title: string; icon?: IconName; on?: boolean; onPress: () => void; dark?: boolean }) {
  const c = useColors(), k = useScale()
  return (
    <Press onPress={onPress} selected={!!on} label={title} style={{ minHeight: sz.touch, justifyContent: 'center' }}>
      <View style={[s.row, { height: sz.pill, paddingHorizontal: sp.x4, gap: sp.x2, borderRadius: rad.full, backgroundColor: on ? c.brand : dark ? c.nightRaised : c.surface, borderWidth: 1, borderColor: on ? c.brandInk : dark ? c.nightBorder : c.border }]}>
        {icon && <Icon name={icon} size={ic.sm} color={on ? c.onBrand : c.brandInk} />}<Txt v="label" c={on ? 'onBrand' : dark ? 'nightText' : 'text'} style={{ fontSize: 14 * k }}>{title}</Txt>
      </View>
    </Press>
  )
}
/** `keep`: one is the least, there is nothing to remove. */
export function Stepper({ qty, onChange, name, keep }: { qty: number; onChange: (n: number) => void; name: string; keep?: boolean }) {
  const c = useColors(), { t } = useApp()
  const btn = (icon: IconName, label: string, to: number, off = false) => <Press label={`${label}, ${name}`} disabled={off} onPress={() => onChange(to)} style={[s.center, { width: sz.touch, height: sz.touch }]}><Icon name={icon} size={18} color={c.brandInk} stroke={2.4} /></Press>
  return (
    <View style={[s.row, { borderRadius: rad.full, backgroundColor: c.peach, alignSelf: 'flex-start' }]}>
      {btn(qty === 1 && !keep ? 'bin' : 'minus', qty === 1 && !keep ? t('Remove', 'إزالة') : t('One less', 'أنقص واحدة'), qty - 1, keep && qty === 1)}
      <Txt v="label" accessibilityLiveRegion="polite" style={{ minWidth: sp.x5, textAlign: 'center' }}>{qty}</Txt>
      {btn('plus', t('One more', 'زد واحدة'), qty + 1, qty >= 20)}
    </View>
  )
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors(), { rtl } = useApp(), x = useTimedValue(on ? 1 : 0, ms.quick)
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 20 * (rtl ? -1 : 1) }] }))
  return <Press role="switch" checked={on} label={label} onPress={() => onChange(!on)} style={{ minHeight: sz.touch, justifyContent: 'center' }}><View style={{ width: sz.input, height: sp.x8, borderRadius: rad.full, padding: 3, borderWidth: 1, borderColor: on ? c.brandInk : c.textMuted, backgroundColor: on ? c.brand : c.border }}><Animated.View style={[{ width: sp.x6, height: sp.x6, borderRadius: rad.full, backgroundColor: c.onBrand }, knob]} /></View></Press>
}
export function Field({ label, error, ...rest }: { label: string; error?: string } & TextInputProps) {
  const c = useColors(), type = useText(), { lang } = useApp(), [focus, setFocus] = useState(false)
  return (
    <View style={{ gap: sp.x2 }}>
      <Txt v="caption" c="textMuted" w={700}>{label}</Txt>
      <TextInput {...rest} {...(Platform.OS === 'web' && !rest.value && /[\u0600-\u06ff]/.test(rest.placeholder ?? '') ? { dir: 'rtl' } : {})} accessibilityLabel={label} placeholderTextColor={c.textMuted} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={[type('body'), { color: c.text, minHeight: sz.input, borderRadius: rad.md, paddingHorizontal: sp.x4, paddingVertical: sp.x3, backgroundColor: c.surfaceRaised, borderWidth: focus || error ? 2 : 1, borderColor: error ? c.danger : focus ? c.brandInk : c.border, /* lint-ok: a native text field has no start */ textAlign: lang === 'ar' ? 'right' : 'left' }, Platform.OS === 'web' && noRing, rest.style]} />
      {!!error && <View accessibilityLiveRegion="polite" style={[s.row, { gap: sp.x2 }]}><Icon name="warning" size={ic.sm} color={c.danger} /><Txt v="caption" c="danger" style={s.fill}>{error}</Txt></View>}
    </View>
  )
}
/** Appears after 200 ms, never sooner, in the size of what is coming. */
export function Skeleton({ w, h, r = rad.md }: { w: number | `${number}%`; h: number; r?: number }) {
  const c = useColors(), [show, setShow] = useState(false), o = useTimedValue(show ? 1 : 0, ms.base)
  useEffect(() => { const id = setTimeout(() => setShow(true), 200); return () => clearTimeout(id) }, [])
  const st = useAnimatedStyle(() => ({ opacity: o.value }))
  return <Animated.View aria-hidden style={[{ width: w, height: h, borderRadius: r, backgroundColor: c.peach }, st]} />
}
