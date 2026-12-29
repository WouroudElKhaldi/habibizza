import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { cancelAnimation, useSharedValue } from 'react-native-reanimated'
import { sceneOf, seedWorld, type Fulfilment, type Order, type OrderStatus, type Stage as Dish } from '@hbz/fixtures'
import type { PizzaScene } from '@hbz/pizza'
import type { Lang } from '@hbz/shared'
import { tokens } from '@hbz/tokens'
import { BlurSwitcher, Confetti, RollingPrice, timing } from '../motion'
import { PizzaCanvas } from '../pizza/PizzaCanvas'
import { TrackingScreen } from './TrackingScreen'
import { Button, C, Txt, X, textStyle } from './ui'

const parts = ['Build A02-A06', 'Swipe A08', 'Extra A11', 'Price A09', 'Confetti A26', 'Tracking A17-A26'] as const
type Part = (typeof parts)[number]
/** Every animation alone, at 1x and 0.25x. For us, not for customers: English only. */
export function Lab() {
  const [part, setPart] = useState<Part>('Build A02-A06')
  const [slow, setSlow] = useState(1)
  const world = useMemo(() => seedWorld(Date.now()), [])
  const pizzas = world.products.filter((p) => p.base.crust)
  const scenes = pizzas.map((p) => sceneOf(p))
  const scene = scenes[0]
  const sample = world.orders.find((o) => o.fulfilment === 'DELIVERY' && o.delivery) ?? world.orders[0]
  if (!scene || !sample) return null
  return (
    <View style={s.page}>
      <ScrollView horizontal style={s.bar} contentContainerStyle={s.chips}>
        <Chip on={slow === 4} label={slow === 1 ? '1x' : '0.25x'} press={() => setSlow(slow === 1 ? 4 : 1)} />
        {parts.map((p) => <Chip key={p} on={p === part} label={p} press={() => setPart(p)} />)}
      </ScrollView>
      <View style={s.fill} key={part}>
        {part === 'Build A02-A06' && <Build scenes={scenes} slow={slow} />}
        {part === 'Swipe A08' && <Swipe scenes={scenes} slow={slow} />}
        {part === 'Extra A11' && <Extra scene={scene} />}
        {part === 'Price A09' && <Price />}
        {part === 'Confetti A26' && <Party slow={slow} />}
        {part === 'Tracking A17-A26' && <Track order={sample} scene={scene} slow={slow} />}
      </View>
    </View>
  )
}
const Chip = ({ label, on, press }: { label: string; on: boolean; press: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={press} style={[s.chip, on && s.on]}><Txt type="caption" lang="en" color={on ? 'onGold' : 'nightText'}>{label}</Txt></Pressable>
)

function Build({ scenes, slow }: { scenes: PizzaScene[]; slow: number }) {
  const build = useSharedValue(0)
  const [i, setI] = useState(0)
  const [run, setRun] = useState(0)
  useEffect(() => { build.value = 0; build.value = timing(1, 2000 * slow, 'linear'); return () => cancelAnimation(build) }, [run, i, slow, build])
  const scene = scenes[i % scenes.length]
  return (
    <View style={s.center}>
      {scene && <PizzaCanvas scene={scene} size={300} build={build} />}
      <View style={s.chips}>{[0, 0.25, 0.5, 0.75, 1].map((v) => <Chip key={v} on={false} label={String(v)} press={() => { build.value = v }} />)}</View>
      <Button lang="en" label="Play" onPress={() => setRun(run + 1)} />
      <Button lang="en" kind="ghost" label={`Next pizza (${scene?.id})`} onPress={() => setI(i + 1)} />
    </View>
  )
}
function Swipe({ scenes, slow }: { scenes: PizzaScene[]; slow: number }) {
  const rotation = useSharedValue(0)
  const [i, setI] = useState(0)
  const scene = scenes[i % scenes.length]
  const go = () => { rotation.value = timing(-90, 200 * slow, 'inOut'); setTimeout(() => { setI((n) => n + 1); rotation.value = 90; rotation.value = timing(0, 200 * slow) }, 200 * slow) }
  return <View style={s.center}>{scene && <PizzaCanvas scene={scene} size={300} rotation={rotation} />}<Button lang="en" label="Next" onPress={go} /></View>
}
function Extra({ scene }: { scene: PizzaScene }) {
  const keys = ['fresh-basil', 'mushrooms', 'jalapeno', 'black-olives']
  const [on, setOn] = useState<string[]>([])
  const now: PizzaScene = { ...scene, toppings: [...scene.toppings.filter((t) => !keys.includes(t.key)), ...on.map((key) => ({ key, side: 'WHOLE' as const }))] }
  return <View style={s.center}><PizzaCanvas scene={now} size={300} /><View style={s.chips}>{keys.map((k) => <Chip key={k} label={k} on={on.includes(k)} press={() => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])} />)}</View></View>
}
function Price() {
  const [v, setV] = useState(1500)
  return <View style={s.center}><RollingPrice text={`$${(v / 100).toFixed(2)}`} style={textStyle('display', 'en')} /><BlurSwitcher id={v}><Txt type="h2" lang="en">{`Total ${v}`}</Txt></BlurSwitcher><Button lang="en" label="+ $1.50" onPress={() => setV(v + 150)} /><Button kind="ghost" lang="en" label="- $1" onPress={() => setV(v - 100)} /></View>
}
function Party({ slow }: { slow: number }) {
  const [n, setN] = useState(1)
  const { width } = useWindowDimensions()
  return <View style={s.center}><View style={s.fill} /><Button lang="en" label="Throw" onPress={() => setN(n + 1)} /><Confetti run={n} width={width} height={600} speed={1 / slow} /></View>
}

const steps: [string, OrderStatus, Dish, number][] = [
  ['Pending', 'PENDING', 'QUEUED', 20], ['Placed', 'CONFIRMED', 'QUEUED', 30], ['Oven', 'PREPARING', 'OVEN', 12], ['Slice', 'PREPARING', 'SLICE', 5], ['Box', 'PREPARING', 'PACK', 3], ['Ready', 'READY', 'READY', 40], ['Ride', 'OUT_FOR_DELIVERY', 'READY', 8], ['Done', 'DELIVERED', 'SERVED', 1],
  ['Rejected', 'REJECTED', 'QUEUED', 1], ['Cancelled', 'CANCELLED', 'QUEUED', 1], ['Refunded', 'REFUNDED', 'QUEUED', 1], ['Pay failed', 'PAYMENT_FAILED', 'QUEUED', 1],
]
function Track({ order, scene, slow }: { order: Order; scene: PizzaScene; slow: number }) {
  const [at, setAt] = useState({ i: 0, since: Date.now() })
  const [kind, setKind] = useState<Fulfilment>('DELIVERY')
  const [lang, setLang] = useState<Lang>('en')
  const [tipMinor, setTip] = useState(0)
  const [auto, setAuto] = useState(false)
  const [rating, setRating] = useState<Order['rating']>()
  const step = steps[at.i] ?? steps[0]
  const go = (i: number) => setAt({ i, since: Date.now() })
  const sec = (step?.[3] ?? 1) * slow
  useEffect(() => { if (!auto || at.i >= 7) return; const id = setTimeout(() => go(kind !== 'DELIVERY' && at.i === 5 ? 7 : at.i + 1), Math.min(sec, 10) * 1000); return () => clearTimeout(id) }, [auto, at, sec, kind])
  if (!step) return null
  const now: Order = {
    ...order, status: step[1], fulfilment: kind, createdAt: at.since, stageStartedAt: at.since, stageExpectedSec: sec, tableNumber: '7', rating,
    lines: order.lines.map((l) => ({ ...l, stage: step[2] })), quote: { ...order.quote, tipMinor },
  }
  return (
    <View style={s.fill}>
      <ScrollView horizontal style={s.bar} contentContainerStyle={s.chips}>
        <Chip label="Play all" on={auto} press={() => { setAuto(!auto); if (!auto) go(0) }} />
        <Chip label={kind} on={false} press={() => setKind(kind === 'DELIVERY' ? 'PICKUP' : kind === 'PICKUP' ? 'DINE_IN' : 'DELIVERY')} />
        <Chip label={lang} on={false} press={() => setLang(lang === 'en' ? 'ar' : 'en')} />
        {steps.map(([name], i) => <Chip key={name} label={name} on={i === at.i} press={() => go(i)} />)}
      </ScrollView>
      <TrackingScreen key={`${kind}${lang}`} order={now} scene={scene} lang={lang} speed={1} slow={slow} onBack={() => go(0)} onCancel={() => go(9)} onTip={setTip} onRate={(stars, comment) => setRating({ stars, comment })} onReorder={() => go(0)} />
    </View>
  )
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.nightBg }, fill: { flex: 1 }, bar: { flexGrow: 0 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: X.x2, padding: X.x2 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: X.x5 },
  chip: { minHeight: tokens.size.touch, justifyContent: 'center', paddingHorizontal: X.x4, borderRadius: tokens.radius.full, backgroundColor: C.nightRaised }, on: { backgroundColor: C.gold },
})
