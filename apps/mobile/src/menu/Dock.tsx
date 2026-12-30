import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSequence } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { quoteLines } from '@hbz/fixtures'
import { formatMoney } from '@hbz/shared'
import { ms, spring, timing, useReducedMotion, useTimedValue } from '../motion'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { Icon, type IconName } from '../ui/Icon'
import { Press } from '../ui/controls'
import { FORM, useFrame } from '../ui/frame'
import { PizzaPicture } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'

/** The room the bar takes, without the strip of the phone below it. */
export const DOCK = sz.tabBar
const ICON = 24
export type TabName = 'index' | 'menu' | 'orders' | 'me' | 'search' | 'pizza' | 'pizzas'
type Item = { icon: IconName; label: string; on: boolean; onPress: () => void; says?: string; count?: number; dot?: boolean }
/** The bar at the bottom: five places of the same width, the cart in the middle. */
export function Dock({ tab, go }: { tab: TabName; go: (t: TabName) => void }) {
  const { t, world, me, lang, myOrders, news } = useApp(), { openOrder, orderOpen, flight, quiet } = useUi(), c = useColors(), inset = useSafeAreaInsets()
  const count = me.basket.reduce((n, l) => n + l.qty, 0), total = quoteLines(world, me.basket, { fulfilment: 'PICKUP' }).subtotalMinor
  const live = myOrders.some((o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(o.status))
  const shown = useTimedValue(quiet ? 0 : 1, ms.slow), rise = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 40 }] }))
  const cart = t('Cart', 'السلة')
  const items: Item[] = [
    { icon: 'home', label: t('Home', 'الرئيسية'), on: tab === 'index', onPress: () => go('index') },
    { icon: 'slice', label: t('Menu', 'القائمة'), on: ['menu', 'search', 'pizza', 'pizzas'].includes(tab), onPress: () => go('menu') },
    { icon: 'bag', label: cart, on: orderOpen, onPress: openOrder, count, says: count ? `${cart}, ${count}, ${formatMoney(total, world.settings.currency, lang)}` : cart },
    { icon: 'ticket', label: t('Orders', 'الطلبات'), on: tab === 'orders', onPress: () => go('orders'), dot: live, says: live ? t('Orders, one is on its way', 'الطلبات، لديك طلب جارٍ') : undefined },
    { icon: 'user', label: t('Me', 'حسابي'), on: tab === 'me', onPress: () => go('me'), count: news, says: news ? t(`Me, new messages: ${news}`, `حسابي، رسائل جديدة: ${news}`) : undefined },
  ]
  return (
    <Animated.View style={[rise, { position: 'absolute', bottom: 0, start: 0, end: 0, paddingBottom: inset.bottom, backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.border }]}>
      <View accessibilityRole="tablist" style={[s.row, { width: '100%', maxWidth: FORM, alignSelf: 'center' }]}>{items.map((x) => <View key={x.icon} style={s.fill}><Tab {...x} /></View>)}</View>
      {flight?.to === 'bar' && <ToCart key={flight.id} />}
    </Animated.View>
  )
}
function Tab({ icon, label, on, onPress, says, count = 0, dot }: Item) {
  const c = useColors(), ink = on ? 'tomatoInk' : 'textMuted', bump = useSharedValue(1), was = useRef(count)
  useEffect(() => { if (count > was.current) bump.value = withSequence(timing(1.2, ms.quick), spring(1, 'press')); was.current = count }, [count, bump])
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }))
  return (
    <Press role="tab" selected={on} label={says ?? label} onPress={onPress} style={[s.center, { minHeight: DOCK - 1, gap: sp.x1 }]}>
      <Animated.View style={pop}>
        <Icon name={icon} color={c[ink]} size={ICON} />
        {count > 0 && <View style={[s.center, { /* lint-ok: the number on the icon */ position: 'absolute', top: -6, start: 14, minWidth: 20, height: 20, borderRadius: rad.full, paddingHorizontal: 5, backgroundColor: c.tomato, borderWidth: 1, borderColor: c.surface }]}><Txt v="caption" w={800} c="onTomato" style={{ /* lint-ok: stays inside its circle */ fontSize: 12, lineHeight: 16 }}>{count > 99 ? '99+' : count}</Txt></View>}
        {dot && <View style={{ /* lint-ok: the dot on an icon */ position: 'absolute', top: -3, end: -4, width: 10, height: 10, borderRadius: rad.full, backgroundColor: c.tomato, borderWidth: 1, borderColor: c.surface }} />}
      </Animated.View>
      <Txt v="caption" w={on ? 800 : 500} c={ink} numberOfLines={1} adjustsFontSizeToFit>{label}</Txt>
    </Press>
  )
}
/** The pizza shrinks into the cart, which stands in the middle in both languages. */
function ToCart() {
  const { flight, landed } = useUi(), { width, left, height } = useFrame(), inset = useSafeAreaInsets(), reduced = useReducedMotion(), go = useSharedValue(0)
  useEffect(() => { go.value = timing(1, reduced ? 150 : 600, 'out', (done) => { 'worklet'; if (done) scheduleOnRN(landed) }) }, [go, landed, reduced])
  const f = flight?.from ?? { x: 0, y: 0, size: 1 }, top = height - DOCK - inset.bottom
  const tx = width / 2, ty = top + ICON, x0 = f.x - left + f.size / 2, y0 = f.y + f.size / 2
  const st = useAnimatedStyle(() => { const p = go.value, k = reduced ? 0.15 : 1 - 0.88 * p; return { opacity: reduced ? 1 - p : p > 0.9 ? (1 - p) * 10 : 1, transform: [{ translateX: (tx - x0) * p }, { translateY: (ty - y0) * p * p }, { scale: k }] } })
  if (!flight) return null
  return <Animated.View pointerEvents="none" style={[{ /* lint-ok: measured on the screen, so not start */ position: 'absolute', left: x0 - f.size / 2, top: y0 - f.size / 2 - top }, st]}><PizzaPicture scene={flight.scene} size={f.size} /></Animated.View>
}
