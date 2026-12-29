import { createContext, useContext, type ReactNode } from 'react'
import { useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, type SharedValue } from 'react-native-reanimated'
import { useApp } from '../state/app'
import { FADE_MS, ms, timing, useReducedMotion } from '../motion'

const Shown = createContext<SharedValue<number> | null>(null)
const FAR = 100_000
const part = (v: number, from: number, length: number) => { 'worklet'; const p = Math.min(1, Math.max(0, (v - from) / length)); return 1 - (1 - p) ** 3 }

/** A part of a long page that arrives when you scroll to it, once. `ready` holds everything back while something else plays. */
export function Reveal({ scroll, ready, order = 0, style, children }: { scroll: SharedValue<number>; ready: SharedValue<number>; order?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { height } = useWindowDimensions(), reduced = useReducedMotion(), top = useSharedValue(FAR), v = useSharedValue(0)
  useAnimatedReaction(() => ready.value > 0.6 && top.value < scroll.value + height * 0.9, (now, before) => {
    if (now && !before && v.value === 0) v.value = reduced ? timing(1, FADE_MS) : withDelay(order * ms.instant * 0.6, timing(1, ms.docking, 'linear'))
  }, [height, reduced, order])
  const st = useAnimatedStyle(() => { const p = part(v.value, 0, 0.7); return { opacity: p, transform: [{ translateY: reduced ? 0 : (1 - p) * 30 }] } })
  return <Shown.Provider value={v}><Animated.View onLayout={(e) => { top.value = e.nativeEvent.layout.y }} style={[style, st]}>{children}</Animated.View></Shown.Provider>
}
/** One of a row inside a Reveal: they come in one after the other from the reading side. */
export function RevealItem({ index, children }: { index: number; children: ReactNode }) {
  const v = useContext(Shown), { rtl } = useApp(), reduced = useReducedMotion(), at = Math.min(index, 4) * 0.1
  const st = useAnimatedStyle(() => { const p = v && !reduced ? part(v.value, at, 0.6) : 1; return { opacity: p, transform: [{ translateX: (1 - p) * 44 * (rtl ? -1 : 1) }, { scale: 0.92 + p * 0.08 }] } })
  return <Animated.View style={st}>{children}</Animated.View>
}
