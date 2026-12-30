import { StatusBar } from 'expo-status-bar'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { wordsFor } from '../../src/order/errors'
import { paymentsOf, Receipt } from '../../src/order/Receipt'
import { sceneFor } from '../../src/menu/data'
import { useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { TrackingScreen } from '../../src/tracking/TrackingScreen'
import { Empty, Page } from '../../src/ui/layout'

const plain = { id: 'plain', crust: 'classic-hand-tossed', sauce: [{ key: 'tomato-sauce', side: 'WHOLE' as const }], cheese: [{ key: 'mozzarella', side: 'WHOLE' as const }], toppings: [] }
export default function Tracking() {
  const { id } = useLocalSearchParams<{ id: string }>(), { t, world: here, worldOf, placeOf, lang, dispatch, reorder, say } = useApp(), world = worldOf(id) ?? here, { openOrder } = useUi(), router = useRouter(), [receipt, setReceipt] = useState(false)
  const order = world.orders.find((o) => o.id === id), first = order?.lines.find((l) => !l.voided && sceneFor(world, l.pick))
  const key = JSON.stringify(first?.pick ?? null)
  const scene = useMemo(() => (first && sceneFor(world, first.pick)) ?? plain, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!order) return <Page title={t('Order', 'الطلب')} onBack={() => router.replace('/')}><Empty title={t('We cannot find this order', 'لم نجد هذا الطلب')} text={t('It may belong to another phone.', 'ربما يعود إلى هاتف آخر.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={() => router.replace('/menu')} /></Page>
  const again = () => { if (order.status === 'PAYMENT_FAILED') { router.replace(`/pay/${id}`); return } reorder(order); router.replace('/menu'); openOrder() }
  return <><StatusBar style="light" /><TrackingScreen order={order} place={placeOf(id)} counter={world.settings[lang === 'ar' ? 'addressAr' : 'addressEn']} scene={scene} lang={lang} speed={world.demo.speed} onBack={() => router.replace('/menu')}
    onCancel={() => { const r = dispatch({ type: 'order.cancel', id }); if (!r.ok) say(wordsFor(r, world, lang)[lang === 'ar' ? 1 : 0]) }}
    onTip={(tipMinor) => { dispatch({ type: 'order.tip', id, tipMinor }) }} onRate={(stars, comment) => { dispatch({ type: 'order.rate', id, stars, ...(comment ? { comment } : {}) }) }} onReorder={again} {...(paymentsOf(world, order).length ? { onReceipt: () => setReceipt(true) } : {})} />
    <Receipt order={order} world={world} place={placeOf(id)} open={receipt} onClose={() => setReceipt(false)} /></>
}
