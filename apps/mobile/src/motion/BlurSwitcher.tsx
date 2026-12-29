import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { FADE_MS, ms, timing, useReducedMotion } from './anim'

type Props = { id: string | number; children: ReactNode; style?: StyleProp<ViewStyle> }
/** Old content blurs out while the new one blurs in. `id` says when it is new. React Native has no view blur on iPhone: there it is a fade with a small scale. */
export function BlurSwitcher({ id, children, style }: Props) {
  const reduced = useReducedMotion()
  const now = useRef({ id, children })
  const [old, setOld] = useState<ReactNode>(null)
  const t = useSharedValue(1)
  useLayoutEffect(() => {
    if (now.current.id !== id) {
      setOld(now.current.children)
      t.value = 0
      t.value = timing(1, reduced ? FADE_MS : ms.base)
    }
    now.current = { id, children }
  }, [id, children, reduced, t])
  const blur = !reduced && Platform.OS !== 'ios'
  const scale = reduced ? 0 : 0.03
  const coming = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 1 - (1 - t.value) * scale }], ...(blur ? { filter: [{ blur: (1 - t.value) * 8 }] } : {}) }))
  const going = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ scale: 1 + t.value * scale }], ...(blur ? { filter: [{ blur: t.value * 8 }] } : {}) }))
  return (
    <View style={style}>
      <Animated.View style={coming}>{children}</Animated.View>
      {old !== null && <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[StyleSheet.absoluteFill, going]}>{old}</Animated.View>}
    </View>
  )
}
