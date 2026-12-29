import { useRouter } from 'expo-router'
import { useEffect, type RefObject } from 'react'
import { useWindowDimensions, type HostInstance } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { Product } from '@hbz/fixtures'
import { FADE_MS, ms, timing, useReducedMotion } from '../motion'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { PizzaPicture } from '../ui/layout'
import { defaultPick, isPizza, productPage, sceneFor } from './data'

/** Opens a dish. A pizza grows out of the small picture you pressed. */
export function useOpenProduct() {
  const router = useRouter(), { world } = useApp(), { growFrom } = useUi(), reduced = useReducedMotion()
  return (product: Product, picture?: RefObject<HostInstance | null>) => {
    const scene = isPizza(product) ? sceneFor(world, defaultPick(product)) : undefined, page = productPage(product)
    if (!scene || !picture?.current || reduced) { router.push(page); return }
    picture.current.measureInWindow((x, y, w) => { if (w) growFrom(scene, { x, y, size: w }); router.push(page) })
  }
}
/** The pizza on its way from the small picture to its place on the pizza page. */
export function GrowLayer() {
  const { grow, grown } = useUi(), { width } = useWindowDimensions(), reduced = useReducedMotion(), go = useSharedValue(0), to = grow?.to
  useEffect(() => { go.value = 0 }, [grow?.id, go])
  useEffect(() => { if (to) go.value = timing(1, reduced ? FADE_MS : ms.slow, 'inOut', (done) => { 'worklet'; if (done) scheduleOnRN(grown) }) }, [to, go, grown, reduced])
  const from = grow?.from ?? { x: 0, y: 0, size: 1 }, end = to ?? from, size = Math.max(end.size, 224), left = (width - Math.min(width, 480)) / 2
  const st = useAnimatedStyle(() => {
    const p = go.value, d = from.size + (end.size - from.size) * p, x = from.x + from.size / 2 + (end.x + end.size / 2 - from.x - from.size / 2) * p, y = from.y + from.size / 2 + (end.y + end.size / 2 - from.y - from.size / 2) * p
    return { transform: [{ translateX: x - size / 2 - left }, { translateY: y - size / 2 }, { scale: d / size }] }
  })
  return grow && <Animated.View key={grow.id} pointerEvents="none" style={[{ /* lint-ok: measured on the screen, so not start */ position: 'absolute', left: 0, top: 0, width: size, height: size }, st]}><PizzaPicture scene={grow.scene} size={size} /></Animated.View>
}
