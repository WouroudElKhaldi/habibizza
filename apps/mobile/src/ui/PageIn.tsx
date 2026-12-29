import { useIsFocused } from 'expo-router'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { FADE_MS, ms, timing, useReducedMotion } from '../motion'

let last = -1
/**
 * Pages come in from the side you are going to. `at` is the place in the tab bar; without it the page is stacked: new ones come from the end, going back shows the old one from the start.
 * When a pizza grows from a small picture into the page, the page itself only fades.
 */
export function PageIn({ at, children }: { at?: number; children: ReactNode }) {
  const focused = useIsFocused(), { rtl } = useApp(), { grow } = useUi(), reduced = useReducedMotion()
  const seen = useRef(false), v = useSharedValue(at === undefined || last >= 0 ? 0 : 1), side = useSharedValue(0)
  useLayoutEffect(() => {
    if (!focused) { v.value = 0; return }
    const way = at === undefined ? (seen.current ? -1 : 1) : at === last ? 0 : at > last ? 1 : -1
    seen.current = true
    if (at !== undefined) last = at
    side.value = grow || reduced ? 0 : way * (rtl ? -1 : 1)
    v.value = timing(1, reduced ? FADE_MS : ms.base)
  }, [focused]) // eslint-disable-line react-hooks/exhaustive-deps
  const st = useAnimatedStyle(() => ({ flex: 1, opacity: v.value, transform: [{ translateX: (1 - v.value) * 36 * side.value }] }))
  return <Animated.View style={st}>{children}</Animated.View>
}
