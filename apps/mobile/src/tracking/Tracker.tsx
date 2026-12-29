import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { translator, type Lang } from '@hbz/shared'
import type { Fulfilment } from '@hbz/fixtures'
import { ms, timing } from '../motion'
import { Icon } from '../ui/Icon'
import { C, Txt, X } from './ui'

const D = 36
/** Four steps with a line that fills towards the next one. `at`: 0 to 3, whole part = the step we are in. `step`: -1 before the oven, 4 when all is done. */
export function Tracker({ at, step, fulfilment, lang }: { at: SharedValue<number>; step: number; fulfilment: Fulfilment; lang: Lang }) {
  const t = translator(lang)
  type Step = readonly [icon: 'flame' | 'cut' | 'plate' | 'box' | 'scooter' | 'bag' | 'pin', name: string]
  const steps: Step[] = [
    ['flame', t('Oven', 'الفرن')], ['cut', t('Slice', 'تقطيع')],
    fulfilment === 'DINE_IN' ? ['plate', t('Plate', 'صحن')] : ['box', t('Box', 'علبة')],
    fulfilment === 'DELIVERY' ? ['scooter', t('Ride', 'توصيل')] : fulfilment === 'PICKUP' ? ['bag', t('Collect', 'استلام')] : ['pin', t('Table', 'الطاولة')],
  ]
  const line = useAnimatedStyle(() => ({ width: `${(Math.min(3, Math.max(0, at.value)) / 3) * 100}%` as const }))
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={steps[Math.min(3, Math.max(0, step))]?.[1]} accessibilityValue={{ min: 0, max: 4, now: Math.max(0, step) }} style={s.all}>
      <View style={s.track}><Animated.View style={[s.fill, line]} /></View>
      {steps.map(([icon, name], i) => (
        <View key={icon} style={s.step}>
          <Dot icon={icon} state={step > i ? 2 : step === i ? 1 : 0} />
          <Txt type="caption" lang={lang} color={step >= i ? 'nightText' : 'nightTextMuted'}>{name}</Txt>
        </View>
      ))}
    </View>
  )
}
function Dot({ icon, state }: { icon: 'flame' | 'cut' | 'plate' | 'box' | 'scooter' | 'bag' | 'pin'; state: 0 | 1 | 2 }) {
  const lit = useSharedValue(state ? 1 : 0), done = useSharedValue(state === 2 ? 1 : 0)
  useEffect(() => { lit.value = timing(state ? 1 : 0, ms.slow); done.value = timing(state === 2 ? 1 : 0, ms.slow) }, [state, lit, done])
  const glow = useAnimatedStyle(() => ({ opacity: lit.value }))
  const before = useAnimatedStyle(() => ({ opacity: 1 - done.value }))
  const after = useAnimatedStyle(() => ({ opacity: done.value, transform: [{ scale: 0.6 + done.value * 0.4 }] }))
  return (
    <View style={s.dot}>
      <Animated.View style={[s.over, s.ember, glow]} />
      <Animated.View style={[s.over, before]}><Icon name={icon} size={20} color={state ? C.onEmber : C.nightTextMuted} /></Animated.View>
      <Animated.View style={[s.over, after]}><Icon name="check" size={20} color={C.onEmber} /></Animated.View>
    </View>
  )
}
const s = StyleSheet.create({
  all: { flexDirection: 'row' }, step: { flex: 1, alignItems: 'center', gap: X.x1 },
  track: { position: 'absolute', top: D / 2 - 1, start: '12.5%', end: '12.5%', height: 2, backgroundColor: C.nightBorder }, fill: { height: 2, backgroundColor: C.ember },
  dot: { width: D, height: D, borderRadius: D / 2, backgroundColor: C.nightRaised, overflow: 'hidden' },
  over: { position: 'absolute', top: 0, /* lint-ok: fills its circle */ left: 0, width: D, height: D, alignItems: 'center', justifyContent: 'center' }, ember: { backgroundColor: C.ember },
})
