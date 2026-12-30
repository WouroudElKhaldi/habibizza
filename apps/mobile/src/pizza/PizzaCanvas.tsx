import '../motion/webColors'
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { Blur, Canvas, Group, Paint, Path, Picture, rect, rrect, type SkPicture } from '@shopify/react-native-skia'
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { layersOf, VIEW, type PieceLayer, type PizzaScene } from '@hbz/pizza'
import { tokens } from '@hbz/tokens'
import { FADE_MS, ms, timing, useReducedMotion } from '../motion/anim'
import { canDraw } from '../motion/graphics'
import { PizzaPicture } from './PizzaPicture'
import { hasArt, loadArt } from './art'
import { BATCHES, recordClipped, recordLayer, recordPrims, type Batch } from './record'

type SV = SharedValue<number>
export type PizzaCanvasProps = {
  scene: PizzaScene
  /** Same frame as PizzaPicture: the pizza itself is 200/216 of this. */
  size: number
  /** 0 to 1: dough, sauce, cheese, toppings, bake. Left out: a finished pizza. */
  build?: SV
  /** 0 raw to 1 baked. Wins over the bake part of `build`. */
  bake?: SV
  /** 0 to 5. The part after the point is how far the current cut has come. */
  cuts?: SV
  /** Degrees. */
  rotation?: SV
  shadow?: boolean
  /** A calm empty plate while the pictures load. */
  plate?: boolean
  /** Skia children behind and in front of the pizza, in points with 0,0 at its centre. One canvas per screen: browsers allow few. */
  under?: ReactNode
  over?: ReactNode
  /** Canvas size compared to `size`. */
  room?: number
}
/** Free room around the pizza, so that pieces can fly in from outside. */
const ROOM = 1.5
/** When each part of `build` happens. */
export const buildSteps = { dough: [0, 0.2], sauce: [0.15, 0.45], cheese: [0.32, 0.6], toppings: [0.5, 0.85], bake: [0.87, 1] } as const
export const CUT_COUNT = 5
const RAD = Math.PI / 180

const part = (v: number, from: number, to: number) => { 'worklet'; return Math.min(1, Math.max(0, (v - from) / (to - from))) }
const easeOut = (t: number) => { 'worklet'; return 1 - (1 - t) ** 3 }

/* ---------- kept recordings: swiping back must not draw everything again ---------- */
function keep<S, T>(max: number, make: (from: S) => T) {
  const kept = new Map<string, T>()
  return (key: string, from: S): T => {
    const hit = kept.get(key) ?? make(from)
    kept.delete(key); kept.set(key, hit)
    if (kept.size > max) kept.delete(kept.keys().next().value ?? '')
    return hit
  }
}
const sceneKey = (scene: PizzaScene) => JSON.stringify(scene)
/** Base layers do not depend on toppings: adding one must not redraw or fade the cheese. */
const baseKeyOf = (scene: PizzaScene) => JSON.stringify([scene.id, scene.crust, scene.sauce, scene.cheese])
const baseOf = keep(30, (scene: PizzaScene) => {
  const l = layersOf(scene)
  return { dough: recordPrims(l.dough), doughBaked: recordPrims(l.doughBaked), sauce: recordClipped(l.sauce), cheese: recordClipped(l.cheese), cheeseBaked: recordClipped(l.cheeseBaked) }
})
/** Call it for the next and previous pizza when nothing moves: loads and prepares what the swipe then does not have to. */
export function warmPizza(scene: PizzaScene) { void loadArt(scene).then(() => { baseOf(baseKeyOf(scene), scene); keptItems(sceneKey(scene), scene) }, () => undefined) }

/* ---------- toppings ---------- */
type Item = { id: string; layer: PieceLayer; batches: Batch[]; born: 'build' | 'drop'; leaving: boolean }
/** One topping looks the same next to others, so adding olives draws only the olives. */
const batchesOf = keep(80, recordLayer)
function itemsOf(scene: PizzaScene): Omit<Item, 'born' | 'leaving'>[] {
  const seen = new Map<string, number>()
  const amounts = new Map([...scene.cheese, ...scene.toppings].map((t) => [`${t.key}:${t.side}`, t.amount ?? 'NORMAL']))
  return layersOf(scene).toppings.map((layer) => {
    const base = `${layer.key}:${layer.side}:${amounts.get(`${layer.key}:${layer.side}`) ?? ''}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { id: `${base}:${n}`, layer, batches: batchesOf(JSON.stringify(layer), layer) }
  })
}
const keptItems = keep(30, itemsOf)
/** Compares with what is on the pizza now: new toppings drop, missing ones lift off. Another pizza (other id) is swapped at once. */
function useItems(scene: PizzaScene, key: string) {
  const fresh = useMemo(() => keptItems(key, scene), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const [state, set] = useState<{ key: string; sceneId: string; items: Item[] }>(() => ({ key, sceneId: scene.id, items: fresh.map((i) => ({ ...i, born: 'build', leaving: false })) }))
  let items = state.items
  if (state.key !== key) {
    const same = state.sceneId === scene.id
    const old = new Map(state.items.map((i) => [i.id, i]))
    const now = new Set(fresh.map((i) => i.id))
    // What stays on the pizza stays the same object, so it is not drawn again.
    items = fresh.map((i) => { const was = same ? old.get(i.id) : undefined; return was && !was.leaving && was.batches === i.batches ? was : { ...i, born: !same ? 'build' : (was?.born ?? 'drop'), leaving: false } })
    if (same) items = [...items, ...state.items.filter((i) => !now.has(i.id)).map((i) => ({ ...i, leaving: true }))]
    set({ key, sceneId: scene.id, items })
  }
  const remove = useRef((id: string) => set((s) => ({ ...s, items: s.items.filter((i) => !(i.id === id && i.leaving)) }))).current
  return { items, remove, sceneId: scene.id }
}

/** A recorded picture ignores the opacity of its group, so a fade needs a layer. Layers cost time: only where something really fades. */
function Fade({ on = true, opacity, children }: { on?: boolean; opacity: SV; children: ReactNode }) {
  return on ? <Group layer={<Paint opacity={opacity} />}>{children}</Group> : <>{children}</>
}

const Topping = memo(function Topping({ item, slot, slots, build, reduced, remove }: { item: Item; slot: number; slots: number; build?: SV; reduced: boolean; remove: (id: string) => void }) {
  /** 0 in the air, 1 on the pizza. */
  const land = useSharedValue(item.born === 'drop' ? 0 : 1)
  const { leaving, id } = item
  useEffect(() => {
    if (leaving) land.value = timing(0, reduced ? FADE_MS : 160, 'inOut', (done) => { 'worklet'; if (done) scheduleOnRN(remove, id) })
    else land.value = timing(1, reduced ? FADE_MS : ms.base, 'linear')
  }, [leaving, id, reduced, land, remove])
  const seen = useDerivedValue(() => Math.min(1, land.value * (reduced || leaving ? 1 : 4)))
  return <Fade on={item.born === 'drop' || leaving} opacity={seen}>{item.batches.map((b, i) => <Pieces key={i} batch={b} index={i} slot={slot} slots={slots} land={land} leaving={leaving} build={build} reduced={reduced} />)}</Fade>
})

function Pieces({ batch, index, slot, slots, land, leaving, build, reduced }: { batch: Batch; index: number; slot: number; slots: number; land: SV; leaving: boolean; build?: SV; reduced: boolean }) {
  // Height above the pizza, 1 to 0. During the build each batch has its own small window.
  const [from, to] = buildSteps.toppings
  const step = (to - from) / (slots * BATCHES + 6)
  const start = from + (slot * BATCHES + index) * step
  const flight = useDerivedValue(() => (reduced ? 0 : 1 - easeOut(part(build ? build.value : 1, start, start + step * 6))))
  const drop = useDerivedValue(() => (reduced ? 0 : leaving ? 1 - land.value : 1 - easeOut(part(land.value, index * 0.12, index * 0.12 + 0.6))))
  const { cos, sin } = { cos: Math.cos(batch.angle), sin: Math.sin(batch.angle) }
  // Pieces that have not started wait at scale 0.
  const transform = useDerivedValue(() => {
    const f = flight.value, d = drop.value
    return [{ translateX: cos * f * 170 }, { translateY: sin * f * 170 - d * (leaving ? 14 : 46) }, { scale: f >= 1 ? 0 : 1 + f * 0.4 + d * (leaving ? -0.1 : 0.45) }]
  })
  // The shadow stays on the pizza and comes closer as the piece lands. That is what makes it feel heavy.
  const under = useDerivedValue(() => {
    const f = flight.value, h = f + drop.value
    return [{ translateX: 1.2 + h * 12 + cos * f * 170 }, { translateY: 2 + h * 22 + sin * f * 170 }, { scale: f >= 1 ? 0 : 1 + h * 0.2 }]
  })
  return (
    <>
      {batch.shadow && <Group transform={under}><Picture picture={batch.shadow} /></Group>}
      <Group transform={transform}><Picture picture={batch.art} /></Group>
    </>
  )
}

/** A new picture fades in over the one before it, for example when the sauce changes. */
function Swap({ picture, sceneId }: { picture: SkPicture; sceneId: string }) {
  const [pair, set] = useState<{ now: SkPicture; old: SkPicture | null; sceneId: string }>({ now: picture, old: null, sceneId })
  const t = useSharedValue(1)
  if (pair.now !== picture) set({ now: picture, old: pair.sceneId === sceneId ? pair.now : null, sceneId })
  useEffect(() => {
    if (!pair.old) { t.value = 1; return }
    t.value = 0
    t.value = timing(1, ms.base)
    const id = setTimeout(() => set((p) => ({ ...p, old: null })), ms.base + 50)
    return () => clearTimeout(id)
  }, [pair, t])
  const out = useDerivedValue(() => 1 - t.value)
  return <>{pair.old && <Fade opacity={out}><Picture picture={pair.old} /></Fade>}<Fade on={!!pair.old} opacity={t}><Picture picture={pair.now} /></Fade></>
}

function Cut({ index, cuts }: { index: number; cuts: SV }) {
  const end = useDerivedValue(() => part(cuts.value, index, index + 1))
  const seen = useDerivedValue(() => (end.value > 0 ? 1 : 0))
  return (
    <Group transform={[{ rotate: index * 36 * RAD }]} opacity={seen}>
      <Path path="M0 -99V99" style="stroke" strokeWidth={2.6} color={tokens.color.nightBg} end={end} />
      <Path path="M1.5 -96V96" style="stroke" strokeWidth={0.7} color={tokens.color.peach} opacity={0.5} end={end} />
    </Group>
  )
}

/** Without a graphics card: the still picture, which fades in, bakes and turns. */
const Still = memo(function Still({ scene, size, build, bake, rotation }: PizzaCanvasProps) {
  const isBaked = () => { 'worklet'; return (bake ? bake.value : build ? part(build.value, buildSteps.bake[0], buildSteps.bake[1]) : 1) >= 0.5 }
  const [baked, setBaked] = useState(isBaked)
  useAnimatedReaction(isBaked, (now, was) => { if (now !== was) scheduleOnRN(setBaked, now) })
  const look = useAnimatedStyle(() => ({ opacity: build ? part(build.value, 0, buildSteps.sauce[1]) : 1, transform: [{ rotate: `${rotation ? rotation.value : 0}deg` }] }))
  return <Animated.View pointerEvents="none" style={[{ width: size, height: size }, look]}><PizzaPicture scene={scene} size={size} baked={baked} /></Animated.View>
})

/** Waits for the pictures. Until they are there the pizza before stays, so nothing flashes. */
const Moving = memo(function Moving(props: PizzaCanvasProps) {
  const [shown, show] = useState(() => (hasArt(props.scene) ? props.scene : null))
  const key = sceneKey(props.scene)
  useEffect(() => {
    let on = true
    const now = JSON.parse(key) as PizzaScene
    if (hasArt(now)) show(now)
    else loadArt(now).then(() => { if (on) show(now) }, () => undefined)
    return () => { on = false }
  }, [key])
  const now = hasArt(props.scene) ? props.scene : shown
  return now ? <Drawn {...props} scene={now} /> : /* The still picture is often there already: no empty moment. */ props.plate ? <PizzaPicture scene={props.scene} size={props.size} /> : <View style={{ width: props.size, height: props.size }} />
})

export const PizzaCanvas = canDraw ? Moving : Still

const Drawn = memo(function Drawn({ scene, size, build, bake, cuts, rotation, shadow = true, under, over, room }: PizzaCanvasProps) {
  const reduced = useReducedMotion()
  const key = sceneKey(scene), baseKey = baseKeyOf(scene)
  const base = useMemo(() => baseOf(baseKey, scene), [baseKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const { items, remove, sceneId } = useItems(scene, key)

  const baked = useDerivedValue(() => (bake ? bake.value : build ? part(build.value, buildSteps.bake[0], buildSteps.bake[1]) : 1))
  const doughT = useDerivedValue(() => easeOut(part(build ? build.value : 1, buildSteps.dough[0], buildSteps.dough[1])))
  const doughMove = useDerivedValue(() => (reduced ? [{ rotate: 0 }, { scale: 1 }] : [{ rotate: (1 - doughT.value) * -250 * RAD }, { scale: doughT.value > 0 ? 0.3 + 0.7 * doughT.value : 0 }]))
  const circle = (q: number) => { 'worklet'; return rrect(rect(-q, -q, q * 2, q * 2), q, q) }
  const sauceT = useDerivedValue(() => part(build ? build.value : 1, buildSteps.sauce[0], buildSteps.sauce[1]))
  const cheeseT = useDerivedValue(() => part(build ? build.value : 1, buildSteps.cheese[0], buildSteps.cheese[1]))
  const sauceClip = useDerivedValue(() => circle(reduced ? 110 : easeOut(sauceT.value) * 104 + 0.01))
  const cheeseClip = useDerivedValue(() => circle(reduced ? 110 : cheeseT.value * 104 + 0.01))
  const toppingsT = useDerivedValue(() => part(build ? build.value : 1, buildSteps.toppings[0], buildSteps.toppings[1]))
  // A finished pizza needs no raw picture below it and no layers.
  const [raw, setRaw] = useState(true)
  useAnimatedReaction(() => baked.value < 1, (now, was) => { if (now !== was) scheduleOnRN(setRaw, now) })
  const cooks = !!(build || bake) && raw, fades = reduced && !!build
  const turn = useDerivedValue(() => [{ rotate: (rotation ? rotation.value : 0) * RAD }])
  const shade = useDerivedValue(() => doughT.value * 0.34)

  // Small pictures in lists do not need the extra room.
  const box = Math.ceil(size * (room ?? (size < 120 ? 1.04 : ROOM)))
  const k = size / VIEW
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Canvas colorSpace="srgb" style={{ position: 'absolute', width: box, height: box, /* lint-ok: centred, the same both ways */ left: (size - box) / 2, top: (size - box) / 2 }}>
        {under && <Group transform={[{ translateX: box / 2 }, { translateY: box / 2 }]}>{under}</Group>}
        <Group transform={[{ translateX: box / 2 }, { translateY: box / 2 }, { scale: k }]}>
          {shadow && <Group opacity={shade} color={tokens.color.text}><Group transform={[{ translateY: 6 }]}><Path path={disc}><Blur blur={5} /></Path></Group></Group>}
          <Group transform={turn}>
            <Fade on={fades} opacity={doughT}><Group transform={doughMove}>
              {cooks && <Swap picture={base.dough} sceneId={sceneId} />}
              <Fade on={cooks} opacity={baked}><Swap picture={base.doughBaked} sceneId={sceneId} /></Fade>
            </Group></Fade>
            <Fade on={fades} opacity={sauceT}><Group clip={sauceClip}><Swap picture={base.sauce} sceneId={sceneId} /></Group></Fade>
            <Fade on={fades} opacity={cheeseT}><Group clip={cheeseClip}>
              {cooks && <Swap picture={base.cheese} sceneId={sceneId} />}
              <Fade on={cooks} opacity={baked}><Swap picture={base.cheeseBaked} sceneId={sceneId} /></Fade>
            </Group></Fade>
            <Fade on={fades} opacity={toppingsT}>{items.map((item, i) => <Topping key={`${sceneId}/${item.id}`} item={item} slot={build ? i : 0} slots={build ? items.length : 1} build={build} reduced={reduced} remove={remove} />)}</Fade>
            {cuts && Array.from({ length: CUT_COUNT }, (_, i) => <Cut key={i} index={i} cuts={cuts} />)}
          </Group>
        </Group>
        {over && <Group transform={[{ translateX: box / 2 }, { translateY: box / 2 }]}>{over}</Group>}
      </Canvas>
    </View>
  )
})
const disc = 'M-97 0A97 97 0 1 0 97 0A97 97 0 1 0 -97 0Z'
