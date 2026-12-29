import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { direction, timing, useReducedMotion } from '../motion'
import { Icon } from '../ui/Icon'
import { C } from './ui'

const AnimatedPath = Animated.createAnimatedComponent(Path)
const H = 92, PIN = 34, N = 40
const wave = (f: number) => H * (0.66 - 0.36 * Math.sin(f * Math.PI * 0.95) - 0.12 * Math.sin(f * Math.PI * 2.6))
/** The road, drawn behind the scooter. `ride` 0 to 1. In Arabic the ride goes from right to left. */
export function Route({ ride, width, rtl, icon }: { ride: SharedValue<number>; width: number; rtl: boolean; icon: 'scooter' | 'plate' }) {
  const reduced = useReducedMotion()
  const f = Array.from({ length: N + 1 }, (_, i) => i / N)
  const xs = f.map((v) => { const x = PIN / 2 + v * (width - PIN * 1.5 - 4); return rtl ? width - x : x })
  const ys = f.map(wave)
  const at = xs.map((x, i) => [x, ys[i] ?? 0] as const)
  const d = at.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const lengths = at.reduce<number[]>((l, [x, y], i) => { const p = at[i - 1]; return [...l, (l[i - 1] ?? 0) + (p ? Math.hypot(x - p[0], y - p[1]) : 0)] }, [])
  const total = lengths[N] ?? 1
  const come = useSharedValue(0)
  useEffect(() => { come.value = timing(1, reduced ? 150 : 400) }, [come, reduced])
  const drawn = useAnimatedProps(() => ({ strokeDashoffset: total - interpolate(ride.value, f, lengths) }))
  const pin = useAnimatedStyle(() => ({ opacity: come.value, transform: [{ translateX: interpolate(ride.value, f, xs) - PIN / 2 }, { translateY: interpolate(ride.value, f, ys) - PIN / 2 }] }))
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" {...direction('ltr', { width, height: H })}>
      <Svg width={width} height={H}>
        <Path d={d} stroke={C.nightBorder} strokeWidth={2.5} strokeDasharray="2 7" strokeLinecap="round" fill="none" />
        <AnimatedPath d={d} stroke={C.ember} strokeWidth={2.5} strokeDasharray={`${total} ${total}`} strokeLinecap="round" fill="none" animatedProps={drawn} />
      </Svg>
      <View style={[s.pin, s.home, { /* lint-ok: a point on the drawn road */ left: rtl ? 0 : width - PIN, top: (ys[N] ?? 0) - PIN / 2 }]}><Icon name={icon === 'scooter' ? 'home' : 'pin'} size={18} color={C.nightText} /></View>
      <Animated.View style={[s.pin, s.rider, pin]}><View style={rtl && s.flip}><Icon name={icon} size={20} color={C.onEmber} /></View></Animated.View>
    </View>
  )
}
const s = StyleSheet.create({
  pin: { position: 'absolute', /* lint-ok: a point on the drawn road */ left: 0, top: 0, width: PIN, height: PIN, borderRadius: PIN / 2, alignItems: 'center', justifyContent: 'center' },
  home: { backgroundColor: C.nightRaised }, rider: { backgroundColor: C.ember }, flip: { transform: [{ scaleX: -1 }] },
})
