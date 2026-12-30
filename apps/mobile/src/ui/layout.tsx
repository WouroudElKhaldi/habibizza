import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { Image, Platform, Pressable, ScrollView, View, type HostInstance, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import mascot from '../../assets/mascot.png'
import mascotLight from '../../assets/mascot-light.png'
import { ms, spring, timing, useReducedMotion } from '../motion'
import { useApp } from '../state/app'
import { Button, IconButton } from './controls'
import { FORM, PHONE, useFrame } from './frame'
import { Icon, type IconName } from './Icon'
import { rad, s, shadow, sp, sz, Txt, useColors, useTheme } from './theme'

export { PizzaPicture } from '../pizza/PizzaPicture'
/** With a thin light edge where the background is dark. */
export function Mascot({ size, onDark }: { size: number; onDark?: boolean }) {
  const dark = useTheme() === 'dark' || onDark
  return <Image accessibilityIgnoresInvertColors aria-hidden source={dark ? mascotLight : mascot} resizeMode="contain" style={{ width: size * 0.77, height: size }} />
}

/** Lets a form ask the page or sheet around it to show its beginning again, or the part that starts at `y`. */
const ToTop = createContext<(y?: number) => void>(() => {})
export const useToTop = () => useContext(ToTop)
function useScroller() { const ref = useRef<ScrollViewInstance>(null); return [ref, useCallback((y = 0) => ref.current?.scrollTo({ y, animated: false }), [])] as const }

const middle = { width: '100%', maxWidth: FORM, alignSelf: 'center' } as const
/** On a wide screen words and fields keep a comfortable width; `full` is for lists and plans, which use all of it. */
export function Page({ title, onBack, close, children, footer, scroll = true, full }: { full?: boolean; title: string; onBack?: () => void; close?: boolean; children: ReactNode; footer?: ReactNode; scroll?: boolean }) {
  const c = useColors(), inset = useSafeAreaInsets(), { t } = useApp(), { wide } = useFrame(), [ref, toTop] = useScroller(), mid = wide && !full && middle
  return (<ToTop.Provider value={toTop}>
    <View style={[s.fill, { backgroundColor: c.bg, paddingTop: inset.top }]}>
      <View style={[s.row, { minHeight: sz.button, paddingHorizontal: sp.x2, gap: sp.x1 }, mid]}>
        {onBack ? <IconButton name={close ? 'close' : 'back'} label={close ? t('Close', 'إغلاق') : t('Back', 'رجوع')} onPress={onBack} /> : <View style={{ width: sp.x3 }} />}
        <Txt v={onBack ? 'title' : 'h1'} accessibilityRole="header" style={s.fill}>{title}</Txt>
      </View>
      {scroll ? <ScrollView ref={ref} showsVerticalScrollIndicator={false} style={s.fill} keyboardShouldPersistTaps="handled" contentContainerStyle={[{ padding: sp.x5, paddingTop: sp.x2, gap: sp.x4, paddingBottom: sp.x10 + (footer ? 0 : 88 + inset.bottom) }, mid]}>{children}</ScrollView> : <View style={s.fill}>{children}</View>}
      {footer && <View style={{ backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.border }}><View style={[{ paddingHorizontal: sp.x5, paddingTop: sp.x3, paddingBottom: Math.max(inset.bottom, sp.x4) }, mid]}>{footer}</View></View>}
    </View>
  </ToTop.Provider>)
}
export function Card({ children, style, tone = 'surface' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'surface' | 'peach' | 'brand' }) {
  const c = useColors()
  return <View style={[{ backgroundColor: c[tone], borderRadius: rad.lg, padding: sp.x4, gap: sp.x3 }, tone === 'surface' && shadow.card, style]}>{children}</View>
}

// Sheets are drawn by one host above the tab bar and the pages.
let over: { id: string; node: ReactNode }[] = []
const listeners = new Set<() => void>()
const setOver = (id: string, node: ReactNode | null) => {
  const at = over.findIndex((o) => o.id === id)
  over = node === null ? over.filter((o) => o.id !== id) : at < 0 ? [...over, { id, node }] : over.map((o) => (o.id === id ? { id, node } : o))
  listeners.forEach((f) => f())
}
export function OverHost() {
  const list = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => over, () => over)
  return <>{list.map((o) => <Fragment key={o.id}>{o.node}</Fragment>)}</>
}
export function Over({ children }: { children: ReactNode }) {
  const id = useId()
  useLayoutEffect(() => { setOver(id, children) })
  useLayoutEffect(() => () => setOver(id, null), [id])
  return null
}

/** In the browser an open sheet is a dialog: the keyboard starts in it, Tab stays in it, and closing goes back to `from`. A phone does this by itself. */
function KeepFocus({ box, from, open }: { box: RefObject<HostInstance | null>; from: RefObject<Element | null>; open: boolean }) {
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null
    if (Platform.OS !== 'web' || !open || !el) return
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })
    const tab = (e: KeyboardEvent) => {
      // Of several open sheets only the one on top answers.
      if (e.key !== 'Tab' || [...document.querySelectorAll('[aria-modal="true"]')].at(-1) !== el) return
      const stops = [...el.querySelectorAll<HTMLElement>('a[href],button,input,textarea,select,[tabindex]')].filter((x) => x.tabIndex >= 0 && !x.matches(':disabled') && x.getClientRects().length > 0)
      const at = document.activeElement, edge = e.shiftKey ? stops[0] : stops.at(-1)
      if (at === edge || at === el && e.shiftKey || !el.contains(at) || !stops.length) { e.preventDefault(); (e.shiftKey ? stops.at(-1) : stops[0])?.focus() }
    }
    document.addEventListener('keydown', tab)
    return () => {
      document.removeEventListener('keydown', tab)
      const at = document.activeElement
      if ((!at || at === document.body || el.contains(at)) && from.current?.isConnected) (from.current as HTMLElement).focus({ preventScroll: true })
    }
  }, [open, box, from])
  return null
}
/** Bottom sheet: drag, scrim tap and back all close it. Moves with the measured sheet spring (A13). */
export function Sheet({ open, onClose, title, children, footer, tall, fixed, onBack, locked, track }: { /** The body fills the sheet and does not scroll, for a map. */ fixed?: boolean; onBack?: () => void; open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; tall?: boolean; locked?: boolean; track?: SharedValue<number> }) {
  const c = useColors(), { t } = useApp(), inset = useSafeAreaInsets(), { height, wide } = useFrame(), reduced = useReducedMotion(), [ref, toTop] = useScroller()
  const [here, setHere] = useState(open)
  const box = useRef<HostInstance>(null), from = useRef<Element | null>(null)
  const own = useSharedValue(height), y = track ?? own, dim = useSharedValue(0)
  useEffect(() => {
    if (open) { if (Platform.OS === 'web') from.current = document.activeElement; setHere(true); y.value = reduced ? timing(0, ms.quick) : spring(0, 'sheet'); dim.value = timing(1, ms.base); return }
    dim.value = timing(0, ms.base)
    y.value = timing(height, 300, 'inOut', (done) => { 'worklet'; if (done) scheduleOnRN(setHere, false) })
  }, [open, height, reduced, y, dim])
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !locked) onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open, locked, onClose])
  const drag = Gesture.Pan().enabled(!locked).activeOffsetY(8).onUpdate((e) => { y.value = Math.max(0, e.translationY) })
    .onEnd((e) => { if (e.translationY > 120 || e.velocityY > 700) scheduleOnRN(onClose); else y.value = spring(0, 'sheet') })
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] })), fade = useAnimatedStyle(() => ({ opacity: dim.value }))
  if (!here) return null
  return (<Over>
    <View style={[s.abs, { zIndex: 20, justifyContent: 'flex-end' }]} accessibilityViewIsModal>
      <Animated.View style={[s.abs, { backgroundColor: c.scrim }, fade]}><Pressable style={s.fill} accessibilityLabel={t('Close', 'إغلاق')} onPress={locked ? undefined : onClose} /></Animated.View>
      <Animated.View ref={box} {...(Platform.OS === 'web' && { role: 'dialog', 'aria-modal': open, 'aria-label': title, tabIndex: -1 })} style={[{ outlineWidth: 0, backgroundColor: c.surface, borderTopStartRadius: rad.sheet, borderTopEndRadius: rad.sheet, maxHeight: height * (fixed ? 0.95 : 0.92), ...(fixed ? { height: height * 0.95 } : tall ? { height: height * 0.86 } : {}) }, wide && middle, shadow.sheet, move]}>
        <KeepFocus box={box} from={from} open={open} />
        <GestureDetector gesture={drag}>
          <View style={{ paddingHorizontal: sp.x5, paddingTop: sp.x2 }}>
            <View style={{ width: sp.x10, height: sp.x1, borderRadius: rad.full, backgroundColor: c.border, alignSelf: 'center' }} />
            <View style={[s.between, { minHeight: sz.button }]}>{onBack && <View style={{ marginStart: -sp.x3 }}><IconButton name="back" label={t('Back', 'رجوع')} onPress={onBack} /></View>}<Txt v="h2" accessibilityRole="header" style={s.fill}>{title}</Txt>{!locked && <IconButton name="close" tone="filled" label={t('Close', 'إغلاق')} onPress={onClose} />}</View>
          </View>
        </GestureDetector>
        {fixed ? <View style={[s.fill, { paddingHorizontal: sp.x5 }]}>{children}</View> : <ScrollView ref={ref} showsVerticalScrollIndicator={false} style={{ flexGrow: tall ? 1 : 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: sp.x5, paddingBottom: sp.x5, gap: sp.x4 }}><ToTop.Provider value={toTop}>{children}</ToTop.Provider></ScrollView>}
        <View style={{ paddingHorizontal: sp.x5, paddingTop: footer ? sp.x3 : 0, paddingBottom: Math.max(inset.bottom, sp.x4) }}>{footer}</View>
        {/* The spring may lift the sheet a little too far: more sheet below, never the page. */}
        <View style={{ position: 'absolute', start: 0, end: 0, top: '100%', height: sp.x16, backgroundColor: c.surface }} />
      </Animated.View>
    </View>
  </Over>)
}
export function Empty({ title, text, action, onAction, icon }: { title: string; text: string; action?: string; onAction?: () => void; icon?: IconName }) {
  const c = useColors()
  return (
    <View style={[s.center, { padding: sp.x8, gap: sp.x3, flexGrow: 1 }]}>
      {icon ? <View style={[s.center, { width: sz.cartThumb, height: sz.cartThumb, borderRadius: rad.full, backgroundColor: c.peach }]}><Icon name={icon} size={36} color={c.brandInk} /></View> : <Mascot size={120} />}
      <Txt v="title" style={{ textAlign: 'center' }}>{title}</Txt><Txt c="textMuted" style={{ textAlign: 'center', /* lint-ok: a comfortable line length */ maxWidth: 300 }}>{text}</Txt>
      {action && <Button title={action} onPress={onAction} style={{ marginTop: sp.x2 }} />}
    </View>
  )
}
/** Offline and server trouble, in the words of error-states.md. */
export function Trouble({ kind, onRetry }: { kind: 'offline' | 'error'; onRetry: () => void }) {
  const { t } = useApp()
  return <Empty icon={kind === 'offline' ? 'globe' : 'warning'} title={kind === 'offline' ? t('You are offline. Your basket is safe.', 'أنت غير متصل. سلتك محفوظة.') : t('Something went wrong on our side.', 'حدث خطأ من جهتنا.')} text={t('Your order is kept on this phone.', 'طلبك محفوظ على هذا الهاتف.')} action={t('Try again', 'حاول مرة أخرى')} onAction={onRetry} />
}
export function SnackBar() {
  const { snack, hush, t } = useApp(), { width, wide } = useFrame(), side = wide ? (width - PHONE) / 2 : sp.x4, c = useColors(), inset = useSafeAreaInsets(), last = useRef(snack)
  if (snack) last.current = snack
  const y = useSharedValue(160)
  useEffect(() => { y.value = timing(snack ? 0 : 160, ms.base) }, [snack, y])
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: 1 - y.value / 160 }))
  return (
    <Animated.View pointerEvents={snack ? 'auto' : 'none'} accessibilityLiveRegion="polite" style={[s.row, { position: 'absolute', zIndex: 40, start: side, end: side, bottom: inset.bottom + sz.tabBar + sp.x8, minHeight: sz.input, borderRadius: rad.md, backgroundColor: c.text, paddingStart: sp.x4, paddingEnd: sp.x1 }, st]}>
      <Txt c="onBrand" style={s.fill}>{last.current?.text}</Txt>
      {last.current?.undo && <Button kind="quiet" style={{ borderWidth: 0, minHeight: sz.touch, paddingHorizontal: sp.x3, backgroundColor: c.gold }} title={t('Undo', 'تراجع')} onPress={() => { last.current?.undo?.(); hush() }} />}
    </Animated.View>
  )
}
