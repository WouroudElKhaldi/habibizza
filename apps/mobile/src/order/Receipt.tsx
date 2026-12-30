import { View } from 'react-native'
import { halalFor, type Method, type Order, type World } from '@hbz/fixtures'
import type { Text } from '@hbz/shared'
import { findProduct } from '../menu/data'
import { useApp } from '../state/app'
import { HalalMark, Price } from '../ui/controls'
import { Card, Sheet } from '../ui/layout'
import { s, sp, Txt, useColors } from '../ui/theme'
import { Totals } from './Lines'

const methods: Record<Method, Text> = { WHISH: ['Whish Money', 'ويش موني'], WHISH_QR: ['Whish QR code', 'رمز ويش'], CASH_ON_DELIVERY: ['Cash on delivery', 'نقدًا عند التوصيل'], CASH_ON_PICKUP: ['Cash at pickup', 'نقدًا عند الاستلام'], CASH_AT_TABLE: ['Cash at the table', 'نقدًا على الطاولة'] }
/** Money that was really taken, and what of it went back. Before that there is no receipt. */
export const paymentsOf = (w: World, o: Order) => w.payments.filter((p) => p.orderId === o.id && ['CAPTURED', 'REFUNDED'].includes(p.status)).sort((a, b) => a.at - b.at)

export function Receipt({ order: o, world, place, open, onClose }: { order: Order; /** The branch that made it. */ world: World; place: string; open: boolean; onClose: () => void }) {
  const { t, lang } = useApp(), c = useColors(), i = lang === 'ar' ? 1 : 0, where = [place, world.settings[i ? 'addressAr' : 'addressEn']].filter(Boolean).join(t(', ', '، '))
  const when = (ms: number) => new Date(ms).toLocaleString(i ? 'ar-LB-u-nu-latn' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' }), rule = <View style={{ height: 1, backgroundColor: c.border }} />
  const paid = (key: string, title: string, minor: number, at?: number) => <View key={key} style={[s.between, { gap: sp.x3 }]}><View style={s.fill}><Txt v="label">{title}</Txt>{at !== undefined && <Txt v="caption" c="textMuted">{when(at)}</Txt>}</View><Price minor={minor} v="label" /></View>
  return (
    <Sheet open={open} onClose={onClose} title={t('Receipt', 'الإيصال')}>
      <View style={{ gap: sp.x1 }}><Txt v="title">{t(`Order ${o.number}`, `طلب ${o.number}`)}</Txt><Txt c="textMuted">{when(o.createdAt)}</Txt>{!!where && <Txt c="textMuted">{where}</Txt>}</View>
      {rule}
      {o.lines.filter((l) => !l.voided).map((l) => { const p = findProduct(world, l.pick.productId), halal = p && halalFor(p, l.pick, findProduct(world, l.pick.other)); return (
        <View key={l.id} style={[s.row, { gap: sp.x3, alignItems: 'flex-start' }]}>
          <View style={[s.fill, { gap: sp.x1 }]}><Txt v="label">{l.qty > 1 ? `${l.qty} × ` : ''}{l.name[i]}</Txt>
            {[l.variantName[i], ...l.labels.map((x) => x[i]), ...l.removed.map((x) => t(`No ${x[0].toLowerCase()}`, `بدون ${x[1]}`))].filter(Boolean).map((x) => <Txt key={x} v="caption" c="textMuted">{x}</Txt>)}
            {halal?.status === 'NOT_HALAL' && <HalalMark halal={halal} size="short" />}</View>
          <Price minor={l.totalMinor} v="label" />
        </View>) })}
      {rule}
      <Totals q={o.quote} delivery={o.fulfilment === 'DELIVERY'} done={{ takenOffMinor: o.adjustedMinor ?? 0 }} />
      {rule}
      {paymentsOf(world, o).flatMap((p) => [paid(p.id, methods[p.method][i], p.amountMinor + p.tipMinor, p.at), ...(p.refundedMinor > 0 ? [paid(`${p.id}-back`, t('Given back to you', 'أُعيد إليك'), p.refundedMinor)] : [])])}
      <Card tone="peach"><Txt>{t('Demo receipt, not a real sale.', 'إيصال تجريبي وليس بيعًا حقيقيًا.')}</Txt></Card>
    </Sheet>
  )
}
