import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { lineAvailable, orderTitle, type Order } from '@hbz/fixtures'
import { findProduct } from '../../src/menu/data'
import { ProductPicture } from '../../src/menu/pictures'
import { useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { Button, Press, Price } from '../../src/ui/controls'
import { useColumns } from '../../src/ui/frame'
import { Card, Empty, Page } from '../../src/ui/layout'
import { Icon } from '../../src/ui/Icon'
import { s, sp, sz, Txt, useColors } from '../../src/ui/theme'

const over = ['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED']
export default function Orders() {
  const { t, lang, world, me, myOrders, placeOf, reorder, say } = useApp(), { openOrder } = useUi(), c = useColors(), router = useRouter(), i = lang === 'ar' ? 1 : 0, big = me.bigText, { n, cell } = useColumns(sp.x5, sp.x4)
  // A narrow card, or large words on a small phone: the price goes under the names, so no name breaks in the middle.
  const tight = cell < 360 && (big || n > 1)
  const list = world.demo.screen === 'empty' ? [] : [...myOrders].sort((a, b) => b.createdAt - a.createdAt), live = list.filter((o) => !over.includes(o.status)), past = list.filter((o) => over.includes(o.status))
  const day = (ms: number) => new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' })
  const at = (o: Order) => { const p = placeOf(o.id); return p && ` · ${p}` }
  const names = (o: Order) => o.lines.map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${l.name[i]}`).join(t(', ', '، '))
  const again = (o: Order) => { const gone = o.lines.flatMap((l) => lineAvailable(world, l.pick))[0]; reorder(o); openOrder(); if (gone) say(t(`We just ran out of ${gone[0]}. Swap it in your order.`, `نفد ${gone[1]} للتو. استبدله في طلبك.`)) }
  if (!list.length) return <Page title={t('Orders', 'الطلبات')}><Empty title={t('Your first order goes here', 'سيظهر طلبك الأول هنا')} text={t('And the one after that, one tap away.', 'والذي بعده بضغطة واحدة.')} action={t('See the menu', 'شاهد القائمة')} onAction={() => router.navigate('/menu')} /></Page>
  return (
    <Page title={t('Orders', 'الطلبات')} full>
      {live.map((o) => <Press key={o.id} label={t(`Follow order ${o.number}`, `تابع الطلب ${o.number}`)} onPress={() => router.push(o.payment.status === 'PENDING' ? `/pay/${o.id}` : `/order/${o.id}`)}><Card tone="brand"><View style={[s.row, { gap: sp.x3 }]}><View style={s.fill}><Txt v="caption" c="onBrandMuted">{t(`Order ${o.number}`, `طلب ${o.number}`)}{at(o)}</Txt><Txt v="title" c="onBrand">{o.payment.status === 'PENDING' ? t('Waiting for your payment', 'بانتظار الدفع') : orderTitle(o)[i]}</Txt><Txt c="onBrandMuted" numberOfLines={1}>{names(o)}</Txt></View><Icon name="chevron" color={c.onBrand} size={26} rtl={lang === 'ar'} /></View></Card></Press>)}
      {past.length > 0 && <Txt v="title" style={{ marginTop: sp.x2 }}>{t('Before', 'السابقة')}</Txt>}
      <View style={[s.wrap, { gap: sp.x4 }]}>{past.map((o) => { const first = o.lines[0], p = findProduct(world, first?.pick.productId); return (
        <Card key={o.id} style={{ width: cell }}>
          <Press label={t(`Order ${o.number}`, `طلب ${o.number}`)} onPress={() => router.push(`/order/${o.id}`)} style={[s.row, { gap: sp.x3 }]}>{p && first && <ProductPicture product={p} pick={first.pick} size={64} />}<View style={[s.fill, { gap: 2 }]}><Txt v="label" numberOfLines={2}>{names(o)}</Txt><Txt v="caption" c="textMuted">{day(o.createdAt)} · {orderTitle(o)[i]}{at(o)}</Txt>{tight && <Price minor={o.quote.totalMinor} v="label" />}</View>{!tight && <Price minor={o.quote.totalMinor} v="label" />}</Press>
          <View style={[s.wrap, { gap: sp.x2 }]}><View style={{ flexGrow: 1 }}><Button kind="dark" title={t('Order again', 'اطلب مرة أخرى')} style={{ minHeight: sz.touch }} onPress={() => again(o)} /></View><View style={{ flexGrow: big ? 1 : 0 }}><Button kind="quiet" title={t('Help', 'مساعدة')} style={{ minHeight: sz.touch }} onPress={() => router.push({ pathname: '/help', params: { order: o.id } })} /></View></View>
        </Card>) })}</View>
    </Page>
  )
}
