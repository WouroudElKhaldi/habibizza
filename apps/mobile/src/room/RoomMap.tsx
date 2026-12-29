import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Platform, View, type ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { CHAIR, chairs, labelFit, middle, nameOf, spotKinds, toneOf, tones, type Floor, type Spot } from '@hbz/fixtures'
import { ms, timing, useReducedMotion } from '../motion'
import { direction } from '../motion/dir'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { rad, s, sp, sz, Txt, useColors, useScale } from '../ui/theme'
import { areaName, firstScale, fitScale, hold, spotAt, ZOOM, zoomIn } from './view'

export type Seen = { number: string; seats: number; taken: boolean }
/** Bring this object into sight. A new `n` does it again. */
export type Focus = { id: string; n: number }

function Glyph({ kind, color }: { kind: Spot['kind']; color: string }) {
  return <Svg width={sp.x5} height={sp.x5} viewBox="0 0 24 24"><Path d={spotKinds[kind].icon} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
}
/** One object at its place. Words always stand upright, also on a turned object. */
function Art({ floor, spot: o, scale, table }: { floor: Floor; spot: Spot; scale: number; table?: Seen }) {
  const c = useColors(), k = useScale(), { lang } = useApp(), [back, front] = tones[toneOf(o)], w = o.w * scale, h = o.h * scale
  const turned = Math.abs((((o.turn % 180) + 180) % 180) - 90) < 45, wide = turned ? h : w, tall = turned ? w : h, upright = { transform: [{ rotate: `${-o.turn}deg` }] }
  const place: ViewStyle = { position: 'absolute', start: o.x * scale, top: o.y * scale, width: w, height: h, transform: [{ rotate: `${o.turn}deg` }] }
  if (table) {
    const fits = tall >= 15 * k && table.number.length * 9 * k <= wide + sp.x2, seat = CHAIR * scale
    return (
      <View style={place}>
        {chairs(o, table.seats).map((q, i) => <View key={i} style={{ position: 'absolute', start: w / 2 + q.x * scale - seat / 2, top: h / 2 + q.y * scale - seat / 2, width: seat, height: seat, borderRadius: seat / 3, backgroundColor: c.textMuted, opacity: 0.45 }} />)}
        <View style={[s.fill, s.center, { borderRadius: o.round ? rad.full : Math.min(rad.sm, w / 5, h / 5), borderWidth: Math.min(2, wide / 12), borderColor: table.taken ? c.textMuted : c.brandInk, backgroundColor: table.taken ? c.textMuted : c.surfaceRaised }]}>
          {fits && <View style={[s.center, upright, { width: wide + sp.x2 }]}><Txt v={wide >= 34 * k ? 'label' : 'caption'} w={700} c={table.taken ? 'bg' : 'text'} numberOfLines={1}>{table.number}</Txt></View>}
        </View>
      </View>
    )
  }
  const name = nameOf(o)[lang === 'ar' ? 1 : 0], fit = spotKinds[o.kind].quiet && !o.name ? 'none' : labelFit(name, wide, tall, k), zone = o.kind === 'ZONE'
  const spot = zone ? areaName(floor, o, Math.min(wide, name.length * 8 * k) / scale, 48 * k / scale) : 'middle', corner = spot === 'left' || spot === 'right'
  const at = spot === 'top' ? 'flex-start' : spot === 'middle' ? 'center' : 'flex-end'
  return (
    <View style={[place, s.center, { overflow: 'hidden', borderRadius: o.round ? rad.full : Math.min(rad.sm, w / 5, h / 5), backgroundColor: zone ? 'transparent' : c[back] }, zone && { justifyContent: at, paddingVertical: sp.x1 }, corner && { alignItems: spot === 'left' ? 'flex-start' : 'flex-end', paddingHorizontal: sp.x2 }, back === 'surfaceRaised' && !zone && { borderWidth: 1, borderColor: c.border }]}>
      {/* An area only tints the floor; its name stays as dark as every other word. */}
      {zone && <View style={[s.abs, { backgroundColor: c[back], opacity: 0.3, borderWidth: 1, borderColor: c.textMuted, borderStyle: 'dashed', borderRadius: rad.sm }]} />}
      {fit !== 'none' && <View style={[s.center, upright, { width: corner ? undefined : wide, gap: 2 }]}>{fit !== 'name' && <Glyph kind={o.kind} color={zone ? c.text : c[front]} />}{fit !== 'icon' && <Txt v="caption" w={700} c={zone ? 'text' : front} style={{ textAlign: 'center' }}>{name}</Txt>}</View>}
    </View>
  )
}
/** Shows which one you asked for. It breathes a few times, or simply stands there with less motion. */
function Ring({ spot: o, scale }: { spot: Spot; scale: number }) {
  const c = useColors(), reduced = useReducedMotion(), v = useSharedValue(0), out = sp.x2
  useEffect(() => { v.value = 0; if (!reduced) v.value = withRepeat(timing(1, ms.slow, 'inOut'), 6, true) }, [reduced, v])
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${o.turn}deg` }, { scale: 1 + v.value * 0.08 }] }))
  return <Animated.View style={[{ position: 'absolute', start: o.x * scale - out, top: o.y * scale - out, width: o.w * scale + out * 2, height: o.h * scale + out * 2, borderWidth: 3, borderColor: c.tomato, borderRadius: o.round ? rad.full : rad.md }, st]} />
}

/** The floor under your finger. The room is never mirrored. It is a picture for the eye: the list under it says the same in words. */
export function RoomMap({ floor, table, focus, onPick, height, children }: { floor: Floor; table: (id: string) => Seen | undefined; focus?: Focus; onPick: (spot: Spot) => void; height: number; /** Words that stand under the plan, beside the zoom. */ children?: ReactNode }) {
  const c = useColors(), { t } = useApp(), reduced = useReducedMotion(), [w, setW] = useState(0), h = height, rw = floor.w, rh = floor.h
  const cx = useSharedValue(rw / 2), cy = useSharedValue(rh / 2), scale = useSharedValue(1)
  // The sheet is drawn at one size and only stretched while it moves; afterwards it is drawn again, so words stay sharp and 13 px.
  const [drawn, setDrawn] = useState(0), was = useRef({ room: '', n: 0 })
  const go = useCallback((x: number, y: number, to: number, jump: boolean) => {
    const px = hold(x, rw, w, to), py = hold(y, rh, h, to)
    cancelAnimation(cx); cancelAnimation(cy); cancelAnimation(scale)
    if (jump) { cx.value = px; cy.value = py; scale.value = to; setDrawn(to); return }
    cx.value = timing(px, ms.slow, 'inOut'); cy.value = timing(py, ms.slow, 'inOut')
    scale.value = timing(to, ms.slow, 'inOut', (done) => { 'worklet'; if (done) scheduleOnRN(setDrawn, to) })
  }, [rw, rh, w, h, cx, cy, scale])
  const wanted = focus && floor.spots.find((x) => x.id === focus.id)
  useLayoutEffect(() => {
    if (!w) return
    const room = `${floor.id} ${rw} ${rh} ${w} ${h}`, fresh = room !== was.current.room, first = firstScale({ w: rw, h: rh }, { w, h })
    if (wanted && focus.n !== was.current.n) { const m = middle(wanted); go(m.x, m.y, Math.max(ZOOM.near, first, fresh ? 0 : scale.value), fresh || reduced); was.current = { room, n: focus.n } }
    else if (fresh) { go(rw / 2, rh / 2, first, true); was.current.room = room }
  }, [floor.id, rw, rh, w, h, focus?.n, wanted, go, reduced]) // eslint-disable-line react-hooks/exhaustive-deps
  const by = useCallback((k: number) => go(cx.value, cy.value, zoomIn(scale.value, k), reduced), [go, cx, cy, scale, reduced])
  const whole = () => go(rw / 2, rh / 2, fitScale({ w: rw, h: rh }, { w, h }), reduced)
  const tap = useCallback((x: number, y: number) => {
    const k = scale.value, hit = spotAt(floor, cx.value + (x - w / 2) / k, cy.value + (y - h / 2) / k, sz.touch / k)
    if (hit) onPick(hit)
  }, [floor, w, h, cx, cy, scale, onPick])

  // A finger can stop a zoom half way, so the sheet is drawn again when it lifts.
  const settle = () => { 'worklet'; scheduleOnRN(setDrawn, scale.value) }
  const pan = Gesture.Pan().minDistance(4).onStart(() => { cancelAnimation(cx); cancelAnimation(cy); cancelAnimation(scale) })
    .onChange((e) => { cx.value = hold(cx.value - e.changeX / scale.value, rw, w, scale.value); cy.value = hold(cy.value - e.changeY / scale.value, rh, h, scale.value) })
    .onEnd((e) => {
      const k = reduced || Math.hypot(e.velocityX, e.velocityY) < 80 ? 0 : 0.12 / scale.value
      if (k) { cx.value = timing(hold(cx.value - e.velocityX * k, rw, w, scale.value), ms.slow); cy.value = timing(hold(cy.value - e.velocityY * k, rh, h, scale.value), ms.slow) }
      settle()
    })
  // The point between the two fingers stays under them.
  const pinch = Gesture.Pinch().onStart(() => { cancelAnimation(cx); cancelAnimation(cy); cancelAnimation(scale) })
    .onChange((e) => {
      const old = scale.value, to = zoomIn(old, e.scaleChange), dx = e.focalX - w / 2, dy = e.focalY - h / 2
      scale.value = to; cx.value = hold(cx.value + dx / old - dx / to, rw, w, to); cy.value = hold(cy.value + dy / old - dy / to, rh, h, to)
    }).onEnd(settle)
  const press = Gesture.Tap().maxDistance(8).onEnd((e) => { scheduleOnRN(tap, e.x, e.y) })

  const box = useRef<ComponentRef<typeof View>>(null)
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const el = box.current as unknown as HTMLElement | null
    // A plain wheel scrolls the page; with Ctrl, or two fingers on a touchpad, it zooms.
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey) return; e.preventDefault(); by(e.deltaY < 0 ? 1.15 : 1 / 1.15) }
    el?.addEventListener('wheel', wheel, { passive: false })
    return () => el?.removeEventListener('wheel', wheel)
  }, [by])
  return (<View style={{ gap: sp.x2 }}>
    <View ref={box} {...direction('ltr', { height, overflow: 'hidden', borderRadius: rad.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.peach })} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={Gesture.Simultaneous(pan, pinch, press)}>
        <View testID="room" aria-hidden collapsable={false} style={[s.abs, s.noSelect]}>
          {drawn > 0 && <Sheet key={`${floor.id} ${drawn}`} floor={floor} table={table} at={drawn} wanted={wanted} n={focus?.n} view={{ w, h, cx, cy, scale }} />}
        </View>
      </GestureDetector>
    </View>
    {/* Not on the plan: there the buttons would cover a table. */}
    <View style={[s.wrap, { alignItems: 'center', columnGap: sp.x3 }]}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: '45%', minHeight: sz.touch, justifyContent: 'center' }}>{children}</View>
      <View style={[s.row, { borderRadius: rad.full, backgroundColor: c.peach, paddingHorizontal: sp.x1 }]}>
        {([['plus', t('Closer', 'تقريب'), () => by(ZOOM.step)], ['minus', t('Further away', 'إبعاد'), () => by(1 / ZOOM.step)], ['grid', t('Whole floor', 'الطابق كله'), whole]] as const).map(([icon, label, act]) => <Press key={icon} label={label} onPress={act} style={[s.center, { width: sz.touch, height: sz.touch }]}><Icon name={icon} color={c.text} /></Press>)}
      </View>
    </View>
  </View>)
}
type Num = { value: number }
function Sheet({ floor, table, at, wanted, n, view: { w, h, cx, cy, scale } }: { floor: Floor; table: (id: string) => Seen | undefined; at: number; wanted?: Spot; n?: number; view: { w: number; h: number; cx: Num; cy: Num; scale: Num } }) {
  const c = useColors()
  // A box without a size, so that it grows from its own corner.
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: w / 2 - cx.value * scale.value }, { translateY: h / 2 - cy.value * scale.value }, { scale: scale.value / at }] }))
  return (
    <Animated.View style={[{ position: 'absolute', start: 0, top: 0, width: 0, height: 0 }, st]}>
      <View style={{ position: 'absolute', start: 0, top: 0, width: floor.w * at, height: floor.h * at, backgroundColor: c.surface }} />
      {floor.spots.map((o) => { const seen = o.tableId ? table(o.tableId) : undefined; return o.kind === 'TABLE' && !seen ? null : <Art key={o.id} floor={floor} spot={o} scale={at} table={seen} /> })}
      {wanted && <Ring key={n} spot={wanted} scale={at} />}
    </Animated.View>
  )
}
