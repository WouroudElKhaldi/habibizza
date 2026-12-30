import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ScrollView, useWindowDimensions, View, type HostInstance } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { sceneOf, type Pick, type Product } from '@hbz/fixtures'
import { haptic, ms, timing, useReducedMotion, useSpringValue } from '../motion'
import { PizzaCanvas, warmPizza } from '../pizza/PizzaCanvas'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { PizzaPicture } from '../pizza/PizzaPicture'
import { PHONE } from '../ui/frame'
import { rad, s, sp, sz, useColors } from '../ui/theme'

type SV = SharedValue<number>
/** Height of the row with the other options. */
export const OPTIONS = 64
/** How far the change to the next pizza has come (0 to 1) and which way. The card moves its words with the same numbers. */
export type Swipe = { p: SV; dir: SV }
type Props = { list: Product[]; index: number; onIndex: (i: number) => void; onShown: (i: number) => void; pick: Pick; size: number; swipe: Swipe; build: SV; dock: SV; heroRef: RefObject<HostInstance | null>; /** The opening has nothing on the table yet, so no plate either. */ plate: boolean; /** It is still on its way from a small picture. */ away?: boolean }

/** One pizza at a time. It does not slide away: it turns like a wheel in place and becomes the next one (A08). */
export function Hero({ list, index, onIndex, onShown, pick, size, swipe, build, heroRef, dock, plate, away }: Props) {
  const { rtl } = useApp(), { width } = useWindowDimensions(), reduced = useReducedMotion(), c = useColors()
  const { p, dir } = swipe
  const wrap = useCallback((i: number) => (i + list.length) % list.length, [list.length])
  // Two canvases take turns: the hidden one already holds the neighbour, so nothing blinks.
  const [slots, setSlots] = useState<[number, number]>([index, wrap(index + 1)])
  const [front, setFront] = useState<0 | 1>(0)
  const frontV = useSharedValue(0), busy = useSharedValue(false), target = useRef(index)
  const n = list.length
  useEffect(() => { // Another list or a jump from outside.
    if (slots[front] === index && slots[front === 0 ? 1 : 0] < n) return
    setSlots(front === 0 ? [index, wrap(index + 1)] : [wrap(index + 1), index])
  }, [index, n]) // eslint-disable-line react-hooks/exhaustive-deps
  // The neighbours are drawn ahead while nothing moves, so the first swipe does not wait for them.
  useEffect(() => { const id = setTimeout(() => { for (const d of [1, -1]) { const q = list[wrap(index + d)]; if (q) warmPizza(sceneOf(q)) } }, 400); return () => clearTimeout(id) }, [index, list, wrap])
  const prepare = useCallback((d: number, to?: number) => { const next = to ?? wrap(index + d); target.current = next; setSlots((x) => (front === 0 ? [x[0], next] : [next, x[1]])) }, [front, index, wrap])
  const finish = useCallback(() => {
    const f = front === 0 ? 1 : 0, now = target.current
    setFront(f); onIndex(now)
    setSlots(f === 0 ? [now, wrap(now + 1)] : [wrap(now + 1), now])
    busy.value = false
    haptic('light')
  }, [front, onIndex, wrap, busy])
  const run = (from: number) => {
    'worklet'
    busy.value = true
    p.value = timing(1, reduced ? 150 : Math.max(160, ms.slow * (1 - from)), 'out', (ok) => { 'worklet'; if (!ok) return; frontV.value = 1 - frontV.value; p.value = 0; scheduleOnRN(finish) })
  }
  const step = (d: 1 | -1, to?: number) => { if (busy.value || n < 2) return; prepare(d, to); dir.value = d; run(0) }
  const flip = rtl ? -1 : 1
  const pan = Gesture.Pan().enabled(n > 1).activeOffsetX([-10, 10]).failOffsetY([-14, 14])
    .onUpdate((e) => {
      if (busy.value) return
      const d = e.translationX * flip < 0 ? 1 : -1
      if (d !== dir.value || p.value === 0) { dir.value = d; scheduleOnRN(prepare, d) }
      p.value = Math.min(0.95, Math.abs(e.translationX) / (/* as far as a thumb goes, also on a tablet */ Math.min(width, PHONE) * 0.7))
    })
    .onEnd((e) => { if (busy.value) return; if (p.value > 0.28 || Math.abs(e.velocityX) > 500) run(p.value); else p.value = timing(0, ms.base) })
  // Badge, dots and words change half-way.
  const shown = useCallback((late: boolean) => onShown(late ? target.current : index), [index, onShown])
  useAnimatedReaction(() => p.value > 0.5, (now, before) => { if (before !== null && now !== before && p.value !== 0) scheduleOnRN(shown, now) }, [shown])

  const scale = useSpringValue(list[index]?.variants.find((v) => v.code === pick.size)?.visualScale ?? 1, 'box')
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.value * (1 - 0.03 * Math.sin(p.value * Math.PI)) }] }))
  const controls = useAnimatedStyle(() => ({ opacity: Math.max(0, dock.value * 1.6 - 0.6) }))
  const slot = (i: 0 | 1) => {
    const product = list[slots[i]]
    return product && <Slot key={i} me={i} front={frontV} swipe={swipe} build={build} size={size} still={reduced} flip={flip} plate={plate} scene={sceneOf(product, i === front ? pick : undefined)} />
  }
  return (
    <View>
      <GestureDetector gesture={pan}>
        <View ref={heroRef} collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={list[index]?.name[rtl ? 1 : 0]} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)} style={[s.center, s.noSelect, { height: size * 1.06 }]}>
          <Animated.View style={[{ width: size, height: size, opacity: away ? 0 : 1 }, grow]}>{slot(0)}{slot(1)}</Animated.View>
        </View>
      </GestureDetector>
      {n > 1 && <Animated.View style={controls}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: OPTIONS }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: sp.x1, paddingHorizontal: sp.x4 }}>
        {list.map((x, i) => <Press key={x.id} label={x.name[rtl ? 1 : 0]} selected={i === index} onPress={() => { if (i !== index) step(i > index ? 1 : -1, i) }} style={[s.center, { width: sz.input, height: sz.input, borderRadius: rad.full, borderWidth: 2, borderColor: i === index ? c.brandInk : 'transparent' }]}><PizzaPicture scene={sceneOf(x)} size={44} /></Press>)}
      </ScrollView></Animated.View>}
    </View>
  )
}
function Slot({ me, front, swipe: { p, dir }, build, size, scene, still, flip, plate }: { me: 0 | 1; front: SV; swipe: Swipe; build: SV; size: number; scene: Parameters<typeof PizzaCanvas>[0]['scene']; still: boolean; flip: number; plate: boolean }) {
  const turn = useDerivedValue(() => (still ? 0 : (front.value === me ? -p.value : 1 - p.value) * 110 * dir.value * flip))
  const st = useAnimatedStyle(() => ({ opacity: front.value === me ? 1 - Math.max(0, p.value * 1.6 - 0.6) : Math.min(1, p.value * 1.6) }))
  return <Animated.View style={[s.abs, st]}><PizzaCanvas scene={scene} size={size} rotation={turn} build={build} plate={plate} /></Animated.View>
}
