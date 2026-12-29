import { ingredient, STAGES, type Fulfilment, type Order, type OrderLine, type Pick, type Stage, type T, type Text, type World } from '@/lib/api'

export const live = (o: Order) => o.lines.filter((l) => !l.voided)
/** An order is as far as its slowest dish (BR-52). */
export const slowest = (o: Order): Stage => STAGES[Math.min(...live(o).map((l) => STAGES.indexOf(l.stage)))] ?? 'SERVED'
export const stageName: Record<Stage, Text> = { QUEUED: ['Waiting', 'بالانتظار'], OVEN: ['Oven', 'الفرن'], SLICE: ['Slice', 'التقطيع'], PACK: ['Pack', 'التغليف'], READY: ['Ready', 'جاهز'], SERVED: ['Served', 'قُدّم'] }
export const whereTo = (o: Order, t: T) => (o.fulfilment === 'DINE_IN' ? t(`Table ${o.tableNumber ?? ''}`, `طاولة ${o.tableNumber ?? ''}`) : o.fulfilment === 'DELIVERY' ? t('Delivery', 'توصيل') : t('Pickup', 'استلام'))
export const fulfilmentIcon = { DINE_IN: 'table', DELIVERY: 'scooter', PICKUP: 'bag' } as const satisfies Record<Fulfilment, string>
export const methodName: Record<Order['payment']['method'], Text> = { WHISH: ['Whish', 'ويش'], WHISH_QR: ['Whish QR', 'رمز ويش'], CASH_ON_DELIVERY: ['Cash on delivery', 'نقدًا عند التوصيل'], CASH_ON_PICKUP: ['Cash at pickup', 'نقدًا عند الاستلام'], CASH_AT_TABLE: ['Cash at table', 'نقدًا على الطاولة'] }

/** Extras by side, the way a cook reads them: what goes everywhere, what goes on one half. */
export function sides(pick: Pick) {
  const of = (portion: 'WHOLE' | 'LEFT' | 'RIGHT') => pick.choices.filter((c) => c.portion === portion).map((c) => { const i = ingredient(c.key); return { name: [i.name, i.nameAr] as Text, amount: c.intensity } })
  return { whole: of('WHOLE'), left: of('LEFT'), right: of('RIGHT') }
}
/** What the kitchen works on now. Orders for later stay away until it is time to start (BR-33). */
export const inKitchen = (w: World, now: number) => w.orders.filter((o) => ['CONFIRMED', 'PREPARING', 'READY'].includes(o.status) && slowest(o) !== 'SERVED' && (!o.scheduledFor || o.scheduledFor - (w.settings.prepMin + 15) * 60_000 < now))
export const enteredStage = (o: Order) => (slowest(o) === 'QUEUED' ? o.history.find((h) => h.status === 'CONFIRMED')?.at ?? o.createdAt : Math.max(...live(o).map((l) => l.stageAt)))
/** Half and half is two pizzas, so staff always read both names. The label was written with the order and stays right when the menu changes. */
const halfLabel = (l: OrderLine) => (l.pick.other ? l.labels.find((x) => x[0].startsWith('Half ')) : undefined)
export const dishName = (l: OrderLine): Text => halfLabel(l) ?? l.name
export const otherLabels = (l: OrderLine) => { const half = halfLabel(l); return l.labels.filter((x) => x !== half) }
export const lineTitle = (l: OrderLine): Text => { const n = dishName(l); return l.variantName[0] ? [`${n[0]} · ${l.variantName[0]}`, `${n[1]} · ${l.variantName[1]}`] : n }
