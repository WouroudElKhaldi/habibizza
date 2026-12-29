import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react'
import { Image, Linking, Platform, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { fromWorld, MAP, tileList, tilesFor, toWorld, worldLength, type LatLng, type Range } from '@hbz/shared'
import { ms, spring, timing, useReducedMotion } from '../motion'
import { direction } from '../motion/dir'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { rad, s, shadow, sp, sz, useColors, useText, useTheme } from '../ui/theme'

export type Area = { at: LatLng; km: number }
export type MapHandle = { jump: (p: LatLng, zoom?: number) => void; nudge: (dx: number, dy: number) => void }
const T = MAP.tile, PIN = 44, LIFT = 12
/** The tile service wants to know which kind of app asks. A browser says so by itself. */
const headers = Platform.OS === 'web' ? undefined : { 'User-Agent': 'RestaurantOrderApp/0.1' }

function Tile({ url, x, y, onDone }: { url: string; x: number; y: number; onDone?: (ok: boolean) => void }) {
  return <Image accessibilityIgnoresInvertColors fadeDuration={0} source={headers ? { uri: url, headers } : { uri: url }} onLoad={() => onDone?.(true)} onError={() => onDone?.(false)} style={{ position: 'absolute', start: x, top: y, width: T, height: T }} />
}
/** The edge of the delivery area and the restaurant, drawn over some tiles. */
function Edge({ area, r }: { area: Area; r: Range }) {
  const c = useColors(), n = T * 2 ** r.z, at = toWorld(area.at), w = (r.x1 - r.x0 + 1) * T, h = (r.y1 - r.y0 + 1) * T, x = at.x * n - r.x0 * T, y = at.y * n - r.y0 * T
  return <Svg width={w} height={h}><Circle cx={x} cy={y} r={worldLength(area.at, area.km) * n} fill={c.brand} fillOpacity={0.07} stroke={c.brand} strokeWidth={3} strokeDasharray="10 7" /><Circle cx={x} cy={y} r={9} fill={c.brand} stroke={c.onBrand} strokeWidth={3} /></Svg>
}
export function Pin({ size = PIN }: { size?: number }) {
  const c = useColors()
  return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M12 23.5C6.500 17 4 13.500 4 9.500a8 8 0 0 1 16 0C20 13.500 17.500 17 12 23.500Z" fill={c.tomato} stroke={c.onTomato} strokeWidth={1.4} /><Circle cx={12} cy={9.5} r={3} fill={c.onTomato} /></Svg>
}
/** Must be readable on every map; the words are the ones the licence asks for. */
export function MapCredit({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useColors(), type = useText()
  const link = Platform.OS === 'web' ? { href: MAP.creditUrl, hrefAttrs: { target: '_blank', rel: 'noopener' } } : { onPress: () => void Linking.openURL(MAP.creditUrl) }
  return <View style={[{ backgroundColor: c.surface, borderRadius: rad.sm, paddingHorizontal: sp.x2, alignSelf: 'flex-start' }, style]}><Text {...link} accessibilityRole="link" style={[type('caption'), { color: c.textMuted }]}>{MAP.credit}</Text></View>
}

type Layer = Range & { ax: number; ay: number }
function Tiles({ layer, area, cx, cy, zoom, w, h, onDone, attempt }: { layer: Layer; area?: Area; cx: SharedValue<number>; cy: SharedValue<number>; zoom: SharedValue<number>; w: number; h: number; onDone?: (ok: boolean) => void; attempt: number }) {
  const { z, ax, ay } = layer
  // A box without a size, so that it grows from its own corner.
  const st = useAnimatedStyle(() => { const n = 2 ** z, px = 256 * 2 ** zoom.value; return { transform: [{ translateX: w / 2 + (ax / n - cx.value) * px }, { translateY: h / 2 + (ay / n - cy.value) * px }, { scale: 2 ** (zoom.value - z) }] } })
  return (
    <Animated.View style={[{ position: 'absolute', start: 0, top: 0, width: 0, height: 0 }, st]}>
      {tileList(layer).map((q) => <Tile key={`${q.key} ${attempt}`} url={q.url} x={(q.x - ax) * T} y={(q.y - ay) * T} onDone={onDone} />)}
      {area && <View style={{ position: 'absolute', start: (layer.x0 - ax) * T, top: (layer.y0 - ay) * T }}><Edge area={area} r={layer} /></View>}
    </Animated.View>
  )
}

/** The map moves, the pin stays in the middle: the address is where it points. Everything zooms around the pin. */
export function PinMap({ ref, start, zoom: first = 16, area, onMove, onTiles, off, attempt = 0, style }: { ref?: Ref<MapHandle>; start: LatLng; zoom?: number; area?: Area; onMove: (p: LatLng) => void; /** Did a map picture arrive? */ onTiles?: (ok: boolean) => void; /** Ask for no pictures at all. */ off?: boolean; attempt?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors(), { t } = useApp(), dark = useTheme() === 'dark', reduced = useReducedMotion()
  const [size, setSize] = useState({ w: 0, h: 0 }), { w, h } = size, [begin] = useState(() => toWorld(start))
  const cx = useSharedValue(begin.x), cy = useSharedValue(begin.y), zoom = useSharedValue(first), lift = useSharedValue(0)
  const [layers, setLayers] = useState<{ top?: Layer; under?: Layer }>({})
  const show = useCallback((r: Range) => setLayers(({ top, under }) => (top && top.z === r.z ? { top: { ...top, ...r }, under } : { top: { ...r, ax: r.x0, ay: r.y0 }, under: top })), [])
  useAnimatedReaction(() => tilesFor(cx.value, cy.value, zoom.value, w, h), (r, was) => { if (w && h && (!was || r.z !== was.z || r.x0 !== was.x0 || r.x1 !== was.x1 || r.y0 !== was.y0 || r.y1 !== was.y1)) scheduleOnRN(show, r) }, [w, h, show])

  const moved = useCallback((x: number, y: number) => onMove(fromWorld(x, y)), [onMove])
  const land = () => { 'worklet'; lift.value = timing(0, ms.quick); scheduleOnRN(moved, cx.value, cy.value) }
  const go = (x: number, y: number, time: number) => {
    'worklet'
    if (!time) { cx.value = x; cy.value = y; land(); return }
    cx.value = timing(x, time, 'out'); cy.value = timing(y, time, 'out', (done) => { 'worklet'; if (done) land() })
  }
  const zoomBy = useCallback((d: number) => { const to = Math.max(MAP.minZoom, Math.min(MAP.maxZoom, Math.round(zoom.value) + d)); zoom.value = reduced ? to : timing(to, ms.base) }, [zoom, reduced])
  useImperativeHandle(ref, () => ({
    // A far jump has no journey: that would load every map picture on the way.
    jump: (p, z) => { const to = toWorld(p); cancelAnimation(cx); cancelAnimation(cy); if (z) zoom.value = z; go(to.x, to.y, 0); if (!reduced) { lift.value = 1; lift.value = spring(0, 'dock') } },
    nudge: (dx, dy) => { const px = T * 2 ** zoom.value; go(cx.value + dx / px, cy.value + dy / px, reduced ? 0 : ms.quick) },
  }))

  const pan = Gesture.Pan().minDistance(3).onStart(() => { cancelAnimation(cx); cancelAnimation(cy); lift.value = timing(1, ms.instant) })
    .onChange((e) => { const px = 256 * 2 ** zoom.value; cx.value -= e.changeX / px; cy.value = Math.max(0.02, Math.min(0.98, cy.value - e.changeY / px)) })
    .onEnd((e) => { const px = 256 * 2 ** zoom.value, k = reduced || Math.hypot(e.velocityX, e.velocityY) < 80 ? 0 : 0.12; go(cx.value - (e.velocityX * k) / px, cy.value - (e.velocityY * k) / px, k ? ms.slow : 0) })
  const pinch = Gesture.Pinch().onChange((e) => { zoom.value = Math.max(MAP.minZoom, Math.min(MAP.maxZoom, zoom.value + Math.log2(e.scaleChange))) }).onEnd(() => { zoom.value = timing(Math.round(zoom.value), ms.quick) })
  const twice = Gesture.Tap().numberOfTaps(2).onEnd(() => { scheduleOnRN(zoomBy, 1) })

  const box = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const el = box.current as unknown as HTMLElement | null; let sum = 0, last = 0
    const wheel = (e: WheelEvent) => { e.preventDefault(); sum += e.deltaY; if (Math.abs(sum) < 40 || e.timeStamp - last < 120) return; last = e.timeStamp; zoomBy(sum < 0 ? 1 : -1); sum = 0 }
    el?.addEventListener('wheel', wheel, { passive: false })
    return () => el?.removeEventListener('wheel', wheel)
  }, [zoomBy])
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: -LIFT * lift.value }] })), dot = useAnimatedStyle(() => ({ opacity: 0.25 + 0.35 * lift.value, transform: [{ scale: 1 + lift.value * 0.5 }] }))
  const common = { cx, cy, zoom, w, h, attempt }
  return (
    <View ref={box} {...direction('ltr', { overflow: 'hidden', borderRadius: rad.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.peach, ...(style as ViewStyle) })} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <GestureDetector gesture={Gesture.Simultaneous(pan, pinch, twice)}>
        <View aria-hidden collapsable={false} style={s.abs}>
          {!off && layers.under && <Tiles key={layers.under.z} layer={layers.under} {...common} />}
          {!off && layers.top && <Tiles key={layers.top.z} layer={layers.top} area={area} onDone={onTiles} {...common} />}
          {dark && <View pointerEvents="none" style={[s.abs, { backgroundColor: c.nightBg, opacity: 0.35 }]} />}
          <View pointerEvents="none" style={{ position: 'absolute', start: w / 2 - PIN / 2, top: h / 2 - PIN, width: PIN, height: PIN }}>
            <Animated.View style={[{ position: 'absolute', bottom: -2, start: PIN / 2 - sp.x1, width: sp.x2, height: sp.x1, borderRadius: rad.full, backgroundColor: c.nightBg }, dot]} />
            <Animated.View style={up}><Pin /></Animated.View>
          </View>
        </View>
      </GestureDetector>
      <View style={[{ position: 'absolute', end: sp.x2, bottom: sp.x8, borderRadius: rad.md, backgroundColor: c.surface }, shadow.card]}>
        {([['plus', t('Closer', 'تقريب'), 1], ['minus', t('Further away', 'إبعاد'), -1]] as const).map(([icon, label, d]) => <Press key={icon} label={label} onPress={() => zoomBy(d)} style={[s.center, { width: sz.touch, height: sz.touch }]}><Icon name={icon} color={c.text} /></Press>)}
      </View>
      <MapCredit style={{ position: 'absolute', start: 0, bottom: 0 }} />
    </View>
  )
}

/** A small map that does not move, with the pin on the spot. */
export function StillMap({ at, zoom = 16, height, off, style, pin = 32 }: { at: LatLng; zoom?: number; height: number; off?: boolean; style?: StyleProp<ViewStyle>; pin?: number }) {
  const c = useColors(), dark = useTheme() === 'dark', [w, setW] = useState(0), { x, y } = toWorld(at), px = T * 2 ** zoom
  return (
    <View aria-hidden pointerEvents="none" {...direction('ltr', { height, overflow: 'hidden', borderRadius: rad.md, backgroundColor: c.peach, ...(style as ViewStyle) })} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && !off && tileList(tilesFor(x, y, zoom, w, height)).map((q) => <Tile key={q.key} url={q.url} x={q.x * T - x * px + w / 2} y={q.y * T - y * px + height / 2} />)}
      {dark && <View style={[s.abs, { backgroundColor: c.nightBg, opacity: 0.35 }]} />}
      {w > 0 && <View style={{ position: 'absolute', start: (w - pin) / 2, top: height / 2 - pin }}><Pin size={pin} /></View>}
    </View>
  )
}
