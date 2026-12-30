import { useEffect } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { BlurMask, Canvas, Circle, DashPathEffect, Group, Path, RadialGradient, RoundedRect, Skia, interpolateColors, vec } from '@shopify/react-native-skia'
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withSequence, type SharedValue } from 'react-native-reanimated'
import type { Fulfilment } from '@hbz/fixtures'
import type { PizzaScene } from '@hbz/pizza'
import { tokens } from '@hbz/tokens'
import { PizzaCanvas } from '../pizza/PizzaCanvas'
import { never, timing, useReducedMotion } from '../motion'
import { canDraw } from '../motion/graphics'
import { Icon } from '../ui/Icon'
import { C } from './ui'

type SV = SharedValue<number>
/** All 0 to 1, except turns (0 to 2) and cuts (0 to 5). */
export type StageValues = { build: SV; bake: SV; turns: SV; cuts: SV; box: SV; lid: SV; moved: SV; heat: SV; seal: SV; tick: SV }
/** Degrees. Much further and the open lid covers the title. */
const OPEN = 104
const TICKS = 72
const TWO_PI = Math.PI * 2

/** The picture in the middle: oven, cutting, box or plate, and the seal at the end. `size` is the square it lives in. */
export function Stage({ v, scene, size, fulfilment, rtl, ending }: { v: StageValues; scene: PizzaScene; size: number; fulfilment: Fulfilment; rtl: boolean; /** Ride or done: mounts the second canvas, for the seal. */ ending: boolean }) {
  const pizza = size * 0.66, boxSize = size * 0.76, plate = fulfilment === 'DINE_IN'
  const rotation = useDerivedValue(() => v.turns.value * 90)
  const height = useAnimatedStyle(() => ({ height: size * (1 - v.moved.value * 0.42) }))
  const group = useAnimatedStyle(() => ({ transform: [{ translateY: -v.moved.value * size * 0.21 }, { scale: 1 - v.moved.value * 0.36 }] }))
  return (
    <Animated.View style={[{ width: size }, height]}>
      <Animated.View style={[{ width: size, height: size }, s.middle, group]}>
        {!canDraw && <StillBox box={v.box} size={plate ? boxSize * 1.04 : boxSize} plate={plate} />}
        <PizzaCanvas scene={scene} size={pizza} build={v.build} bake={v.bake} cuts={v.cuts} rotation={rotation} room={1.95}
          under={<><Oven heat={v.heat} bake={v.bake} size={size} />{plate ? <Plate box={v.box} size={boxSize * 1.04} /> : <Box box={v.box} size={boxSize} />}</>}
          over={<Cutter cuts={v.cuts} pizza={pizza} />} />
        {!plate && <Lid box={v.box} lid={v.lid} size={boxSize} />}
      </Animated.View>
      {ending && (canDraw ? <Seal seal={v.seal} tick={v.tick} size={size} rtl={rtl} /> : <StillSeal seal={v.seal} size={size} />)}
    </Animated.View>
  )
}

function Oven({ heat, bake, size }: { heat: SV; bake: SV; size: number }) {
  const reduced = useReducedMotion()
  const flicker = useSharedValue(1)
  useEffect(() => {
    if (reduced) { flicker.value = 1; return }
    flicker.value = withRepeat(withSequence(timing(0.82, 420, 'inOut'), timing(1, 260, 'inOut'), timing(0.9, 340, 'inOut'), timing(1, 500, 'inOut')), -1, false, undefined, never)
    return () => cancelAnimation(flicker)
  }, [reduced, flicker])
  const r = size * 0.44, dash = (TWO_PI * r) / TICKS, y = -size * 0.3
  const ring = `M0 ${-r}A${r} ${r} 0 1 1 -0.01 ${-r}`
  const lit = useDerivedValue(() => Math.min(1, Math.max(0, bake.value)))
  return (
    <Group opacity={heat}>
      <Circle cx={0} cy={y} r={size * 0.34} opacity={flicker}><RadialGradient c={vec(0, y)} r={size * 0.34} colors={[C.ember, C.tomatoDeep, C.tomatoDeep + '00']} positions={[0, 0.4, 1]} /></Circle>
      <Path path={ring} style="stroke" strokeWidth={9} color={C.nightBorder}><DashPathEffect intervals={[2, dash - 2]} /></Path>
      <Path path={ring} style="stroke" strokeWidth={9} color={C.ember} end={lit}><DashPathEffect intervals={[2, dash - 2]} /></Path>
    </Group>
  )
}

function Cutter({ cuts, pizza }: { cuts: SV; pizza: number }) {
  const reduced = useReducedMotion()
  const r = (pizza * 100) / 216
  const place = useDerivedValue(() => {
    const i = Math.min(4, Math.floor(cuts.value)), f = cuts.value - i
    return [{ rotate: (i * 36 * Math.PI) / 180 }, { translateY: -r - 8 + (2 * r + 16) * f }]
  })
  const seen = useDerivedValue(() => { const f = cuts.value - Math.floor(cuts.value); return reduced || cuts.value >= 5 ? 0 : Math.min(1, Math.min(f, 1 - f) * 8) })
  return (
    <Group transform={place} opacity={seen}>
      <Circle cx={6} cy={10} r={20} color={C.nightBg} opacity={0.4}><BlurMask blur={6} style="normal" /></Circle>
      {/* Seen from above: a thin wheel along the cut and its handle behind. */}
      <Path path="M0 -16V-62" style="stroke" strokeWidth={9} strokeCap="round" color={C.tomato} />
      <Path path="M0 -20V20" style="stroke" strokeWidth={5} strokeCap="round" color={C.nightTextMuted} />
      <Path path="M-1 -18V18" style="stroke" strokeWidth={1.4} strokeCap="round" color={C.onBrand} />
      <Circle cx={0} cy={0} r={5} color={C.gold} />
    </Group>
  )
}

function Plate({ box, size }: { box: SV; size: number }) {
  const place = useDerivedValue(() => [{ scale: 1.12 - box.value * 0.12 }])
  return (
    <Group opacity={box} transform={place}>
      <Circle cx={0} cy={0} r={size / 2} color={C.paper} />
      <Circle cx={0} cy={0} r={size / 2 - 1} style="stroke" strokeWidth={2} color={C.border} />
      <Circle cx={0} cy={0} r={size * 0.42} style="stroke" strokeWidth={2} color={C.border} />
    </Group>
  )
}
function Box({ box, size }: { box: SV; size: number }) {
  const h = size / 2
  return (
    <Group opacity={box}>
      <RoundedRect x={-h} y={-h} width={size} height={size} r={tokens.radius.sm} color={C.kraft} />
      <RoundedRect x={-h + 8} y={-h + 8} width={size - 16} height={size - 16} r={4} color={C.kraftDark} />
    </Group>
  )
}
/** Turns about its back edge towards the viewer. Past 90 degrees we look at its inner side. */
function Lid({ box, lid, size }: { box: SV; lid: SV; size: number }) {
  const turn = useAnimatedStyle(() => ({ opacity: box.value, transformOrigin: 'top', transform: [{ perspective: 830 }, { rotateX: `${(1 - lid.value) * OPEN}deg` }] }))
  const inner = useAnimatedStyle(() => ({ opacity: (1 - lid.value) * OPEN > 90 ? 1 : 0 }))
  const outer = useAnimatedStyle(() => ({ opacity: (1 - lid.value) * OPEN > 90 ? 0 : 1 }))
  return (
    <Animated.View pointerEvents="none" style={[s.over, { width: size, height: size }, turn]}>
      <Animated.View style={[s.fill, s.box, s.lidInside, inner]} />
      <Animated.View style={[s.fill, s.box, s.middle, outer]}>
        <View style={[s.stamp, { width: size * 0.72, height: size * 0.72, borderRadius: size }]} />
        <Image source={require('../../assets/logo.png')} resizeMode="contain" style={{ width: size * 0.64, height: size * 0.22 }} accessibilityIgnoresInvertColors />
      </Animated.View>
    </Animated.View>
  )
}

/** 18 waves; wave height 0 is a plain circle. */
function sealPath(r: number, wave: number) {
  'worklet'
  const path = Skia.PathBuilder.Make()
  for (let i = 0; i <= 144; i++) {
    const a = (i / 144) * Math.PI * 2, q = r * (1 + wave * 0.07 * Math.cos(a * 18))
    if (i === 0) path.moveTo(q, 0); else path.lineTo(Math.cos(a) * q, Math.sin(a) * q)
  }
  path.close()
  return path.build()
}
/** A25: the scooter pin leaves the end of the road, flies over and lands on the box as a green seal. */
function Seal({ seal, tick, size, rtl }: { seal: SV; tick: SV; size: number; rtl: boolean }) {
  const c = size / 2, tall = size * 1.25
  const from = { x: rtl ? size * 0.12 : size * 0.88, y: size * 0.75 }
  const path = useDerivedValue(() => { const t = seal.value; return sealPath(16 + (size * 0.19 - 16) * Math.min(1, t * 1.15), Math.min(1, Math.max(0, (t - 0.25) / 0.4))) })
  const place = useDerivedValue(() => {
    const t = seal.value, u = 1 - t
    // Over the target, then a small drop onto it.
    const top = { x: rtl ? size * 0.2 : size * 0.8, y: size * 0.12 }
    const drop = 1 + 0.12 * Math.sin(Math.min(1, t) * Math.PI)
    return [{ translateX: u * u * from.x + 2 * u * t * top.x + t * t * c }, { translateY: u * u * from.y + 2 * u * t * top.y + t * t * c }, { scale: drop }]
  })
  const light = useDerivedValue(() => interpolateColors(seal.value, [0, 0.4, 0.75], [C.ember, C.gold, C.sealLight]))
  const dark = useDerivedValue(() => interpolateColors(seal.value, [0, 0.4, 0.75], [C.ember, C.gold, C.sealDark]))
  const colors = useDerivedValue(() => [light.value, dark.value])
  const seen = useDerivedValue(() => Math.min(1, seal.value * 12))
  const shade = useDerivedValue(() => 0.3 * seal.value)
  return (
    <Canvas colorSpace="srgb" pointerEvents="none" style={{ position: 'absolute', top: 0, /* lint-ok: drawing */ left: 0, width: size, height: tall }}>
      <Group transform={place} opacity={seen}>
        <Group transform={[{ translateY: 5 }]} opacity={shade}><Path path={path} color={C.nightBg}><BlurMask blur={7} style="normal" /></Path></Group>
        <Path path={path}><RadialGradient c={vec(-size * 0.05, -size * 0.08)} r={size * 0.32} colors={colors} /></Path>
        <Group transform={[{ scale: size / 95 }, { translateX: -12 }, { translateY: -12.4 }]}>
          <Path path="M6.5 12.6L10.6 16.6L18 8.6" style="stroke" strokeWidth={2.6} strokeCap="round" strokeJoin="round" color={C.onSuccess} end={tick} opacity={tick} />
        </Group>
      </Group>
    </Canvas>
  )
}
/* ---------- without a graphics card (motion/graphics.ts): the same box, plate and seal, as plain boxes ---------- */
function StillBox({ box, size, plate }: { box: SV; size: number; plate: boolean }) {
  const look = useAnimatedStyle(() => ({ opacity: box.value }))
  return <Animated.View style={[s.over, s.box, { width: size, height: size }, plate && { borderRadius: size / 2, borderWidth: 2, backgroundColor: C.paper, borderColor: C.border }, look]} />
}
function StillSeal({ seal, size }: { seal: SV; size: number }) {
  const look = useAnimatedStyle(() => ({ opacity: Math.min(1, seal.value * 2) })), d = size * 0.38
  return <Animated.View pointerEvents="none" style={[s.fill, s.middle, look]}><View style={[s.middle, { width: d, height: d, borderRadius: d / 2, backgroundColor: C.sealDark }]}><Icon name="check" size={d * 0.6} stroke={2.6} color={C.onSuccess} /></View></Animated.View>
}
const s = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center' }, over: { position: 'absolute' }, fill: { position: 'absolute', top: 0, /* lint-ok: covers the whole drawing */ left: 0, right: 0, bottom: 0 },
  box: { backgroundColor: C.kraft, borderRadius: tokens.radius.sm, borderWidth: 1, borderColor: C.kraftDark },
  lidInside: { backgroundColor: C.kraftDark, borderColor: C.kraft }, stamp: { position: 'absolute', borderWidth: 1.5, borderColor: C.brand, opacity: 0.5 },
})
