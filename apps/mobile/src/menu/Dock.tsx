import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSequence } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { quoteLines } from '@hbz/fixtures'
import { formatMoney } from '@hbz/shared'
import { ms, RollingPrice, spring, timing, useReducedMotion, useTimedValue } from '../motion'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { Icon, type IconName } from '../ui/Icon'
import { Press } from '../ui/controls'
import { PizzaPicture } from '../ui/layout'
import { rad, s, sp, Txt, useColors, useScale, useText } from '../ui/theme'

export const DOCK = 76
export const FADE = sp.x6
const BEAD = 50
export type TabName = 'index' | 'menu' | 'orders' | 'me' | 'search' | 'pizza' | 'pizzas'
/** Four beads and the basket in one row, so the menu keeps its room. */
export function Dock({ tab, go }: { tab: TabName; go: (t: TabName) => void }) {
  const { t, world, me, lang, myOrders } = useApp(), { openOrder, flight, quiet } = useUi(), c = useColors(), type = useText(), k = useScale(), inset = useSafeAreaInsets(), narrow = useWindowDimensions().width < 350
  const count = me.basket.reduce((n, l) => n + l.qty, 0), total = quoteLines(world, me.basket, { fulfilment: 'PICKUP' }).subtotalMinor
  const live = myOrders.some((o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(o.status))
  const tabs: [TabName, IconName, string][] = [['index', 'home', t('Home', 'الرئيسية')], ['menu', 'slice', t('Menu', 'القائمة')], ['orders', 'ticket', t('Orders', 'الطلبات')], ['me', 'user', t('Me', 'حسابي')]]
  const bump = useSharedValue(1), was = useRef(count)
  useEffect(() => { if (count > was.current) bump.value = withSequence(timing(1.06, ms.quick), spring(1, 'press')); was.current = count }, [count, bump])
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }))
  const shown = useTimedValue(quiet ? 0 : 1, ms.slow), rise = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 40 }] }))
  return (
    <Animated.View pointerEvents="box-none" style={[rise, { position: 'absolute', bottom: 0, start: 0, end: 0, paddingBottom: Math.max(inset.bottom, sp.x3), paddingHorizontal: sp.x4, height: DOCK + Math.max(inset.bottom - sp.x3, 0), backgroundColor: c.bg, justifyContent: 'flex-end' }]}>
      {/* The list fades out under the bar instead of being cut. */}
      <View pointerEvents="none" style={{ position: 'absolute', start: 0, end: 0, top: -FADE, height: FADE }}><Svg width="100%" height={FADE}><Defs><LinearGradient id="dock-fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.bg} stopOpacity={0} /><Stop offset="1" stopColor={c.bg} stopOpacity={1} /></LinearGradient></Defs><Rect width="100%" height={FADE} fill="url(#dock-fade)" /></Svg></View>
      <View style={[s.row, { justifyContent: count ? 'space-between' : 'center' }]}>
        <View accessibilityRole="tablist" style={s.row}>
          <View style={{ /* lint-ok: the string between the beads */ position: 'absolute', start: 20, end: 20, top: 11, bottom: 11, backgroundColor: c.brandDeep }} />
          {tabs.map(([name, icon, label]) => <Bead key={name} on={tab === name || (name === 'menu' && ['search', 'pizza', 'pizzas'].includes(tab))} label={label} onPress={() => go(name)} dot={name === 'orders' && live}><Icon name={icon} color={c.onBrand} size={22} /></Bead>)}
        </View>
        {count > 0 && (
          <Animated.View style={pop}>
            <Press onPress={openOrder} label={`${t('Your order', 'طلبك')}, ${count}, ${formatMoney(total, world.settings.currency, lang)}`} style={[s.row, { height: BEAD + 4, borderRadius: rad.full, backgroundColor: c.tomato, paddingHorizontal: sp.x3, gap: sp.x2 }]}>
              <View><Icon name="bag" color={c.onTomato} size={24} /><View style={[s.center, { /* lint-ok: the little number on the bag */ position: 'absolute', top: -6, end: -8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: c.onTomato }]}><Txt v="caption" w={800} c="tomato" style={{ lineHeight: 18 }}>{count}</Txt></View></View>
              <View style={{ width: 2 }} />{!narrow && <RollingPrice text={formatMoney(total, world.settings.currency, lang)} style={[type('label', 800), { color: c.onTomato, fontSize: 16 * k }]} />}
            </Press>
          </Animated.View>
        )}
      </View>
      {flight?.to === 'bar' && <ToBar key={flight.id} />}
    </Animated.View>
  )
}
function Bead({ on, label, onPress, dot, children }: { on: boolean; label: string; onPress: () => void; dot?: boolean; children: ReactNode }) {
  const c = useColors(), v = useTimedValue(on ? 1 : 0, ms.quick), st = useAnimatedStyle(() => ({ opacity: v.value }))
  return (
    <Press role="tab" selected={on} label={label} onPress={onPress} style={[s.center, { width: BEAD, height: BEAD, borderRadius: BEAD / 2, backgroundColor: c.brandDeep, marginHorizontal: -1 }]}>
      <Animated.View style={[{ /* lint-ok: the ring inside a bead */ position: 'absolute', top: 5, bottom: 5, start: 5, end: 5, borderRadius: BEAD, backgroundColor: c.tomato }, st]} />
      <View style={{ zIndex: 1 }}>{children}</View>
      {dot && <View style={{ /* lint-ok: the dot on a bead */ position: 'absolute', top: 10, end: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: c.ember, borderWidth: 2, borderColor: c.brandDeep }} />}
    </Press>
  )
}
/** The pizza shrinks into the basket. */
function ToBar() {
  const { flight, landed } = useUi(), { rtl } = useApp(), { width, height } = useWindowDimensions(), reduced = useReducedMotion(), go = useSharedValue(0)
  useEffect(() => { go.value = timing(1, reduced ? 150 : 600, 'out', (done) => { 'worklet'; if (done) scheduleOnRN(landed) }) }, [go, landed, reduced])
  const col = Math.min(width, 480), f = flight?.from ?? { x: 0, y: 0, size: 1 }, left = (width - col) / 2
  const tx = rtl ? 70 : col - 70, ty = height - 50, x0 = f.x - left + f.size / 2, y0 = f.y + f.size / 2
  const st = useAnimatedStyle(() => { const p = go.value, k = reduced ? 0.15 : 1 - 0.88 * p; return { opacity: reduced ? 1 - p : p > 0.9 ? (1 - p) * 10 : 1, transform: [{ translateX: (tx - x0) * p }, { translateY: (ty - y0) * p * p }, { scale: k }] } })
  if (!flight) return null
  return <Animated.View pointerEvents="none" style={[{ /* lint-ok: measured on the screen, so not start */ position: 'absolute', left: x0 - f.size / 2, top: y0 - f.size / 2 - (height - DOCK) }, st]}><PizzaPicture scene={flight.scene} size={f.size} /></Animated.View>
}
