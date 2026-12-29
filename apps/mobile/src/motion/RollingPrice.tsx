import { useLayoutEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { FADE_MS, timing, useReducedMotion } from './anim'
import { direction } from './dir'

type Props = { text: string; style?: StyleProp<TextStyle> }
/** Rolls only the characters that changed. Characters are matched from the end, so $9.00 to $10.00 keeps its cents. */
export function RollingPrice({ text, style }: Props) {
  const chars = [...text]
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} {...direction('ltr', s.row)}>
      {chars.map((c, i) => <Slot key={chars.length - i} char={c} style={style} />)}
    </View>
  )
}

function Slot({ char, style }: { char: string; style?: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion()
  const [old, setOld] = useState<string | null>(null)
  const shown = useRef(char)
  const t = useSharedValue(1)
  const up = useSharedValue(1)
  const height = useSharedValue(24)
  useLayoutEffect(() => {
    if (shown.current === char) return
    up.value = char > shown.current ? 1 : -1
    setOld(shown.current)
    shown.current = char
    // Straight to the newest digit: no queue.
    t.value = 0
    t.value = timing(1, reduced ? FADE_MS : 200)
  }, [char, reduced, t, up])
  const move = reduced ? 0 : 0.7
  const coming = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * up.value * height.value * move }] }))
  const going = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ translateY: -t.value * up.value * height.value * move }] }))
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={s.slot} onLayout={(e) => { height.value = e.nativeEvent.layout.height }}>
      <Animated.View style={coming}><Text style={[style, s.digit]}>{char}</Text></Animated.View>
      {old !== null && <Animated.View style={[s.old, going]}><Text style={[style, s.digit]}>{old}</Text></Animated.View>}
    </View>
  )
}
const s = StyleSheet.create({
  // Numbers read left to right in Arabic too.
  row: { flexDirection: 'row' }, slot: { overflow: 'hidden' },
  old: { position: 'absolute', top: 0, /* lint-ok: digits read left to right */ left: 0 }, digit: { fontVariant: ['tabular-nums'] },
})
