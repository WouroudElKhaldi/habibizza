import { useRouter } from 'expo-router'
import { View, type HostInstance } from 'react-native'
import type { RefObject } from 'react'
import { halalFor, lineAvailable, lineLabels, priceOf, visibleProducts, type Line, type Quote } from '@hbz/fixtures'
import type { ColorToken } from '@hbz/tokens'
import { direction } from '../motion/dir'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { Button, HalalMark, Press, Price, Stepper } from '../ui/controls'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { defaultPick, findProduct, isPizza, nameOf, soldOut } from '../menu/data'
import { ProductPicture } from '../menu/pictures'

/** One thing in the order. Tap it to change it. A sold-out line offers the closest swap in place. */
export function OrderLineRow({ line, thumb, hidden }: { line: Line; thumb?: RefObject<HostInstance | null>; hidden?: boolean }) {
  const { world, lang, t, setQty, setMe } = useApp(), { closeOrder } = useUi(), c = useColors(), router = useRouter(), i = lang === 'ar' ? 1 : 0
  const p = findProduct(world, line.pick.productId)
  if (!p) return null
  const size = p.variants.find((v) => v.code === line.pick.size), missing = lineAvailable(world, line.pick), labels = lineLabels(world, line.pick), other = findProduct(world, line.pick.other)
  const swap = missing.length ? visibleProducts(world).filter((q) => q.id !== p.id && q.kind === p.kind && !soldOut(world, q)).sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category) || Math.abs(priceOf(world, defaultPick(a)) - priceOf(world, line.pick)) - Math.abs(priceOf(world, defaultPick(b)) - priceOf(world, line.pick)))[0] : undefined
  return (
    <View style={{ gap: sp.x2, paddingVertical: sp.x2 }}>
      <View style={[s.row, { gap: sp.x3, alignItems: 'flex-start' }]}>
        <View ref={thumb} collapsable={false} style={{ width: sz.cartThumb, height: sz.cartThumb }}>{hidden ? <View style={{ margin: sp.x2, flex: 1, borderRadius: rad.full, backgroundColor: c.peach }} /> : <ProductPicture product={p} pick={line.pick} size={sz.cartThumb} />}</View>
        <View style={[s.fill, { gap: sp.x1 }]}>
          <Press disabled={!isPizza(p)} label={t(`Change ${p.name[0]}`, `عدّل ${p.name[1]}`)} onPress={() => { closeOrder(); router.push({ pathname: '/build/[id]', params: { id: p.id, line: line.id } }) }} style={[{ gap: 2, minHeight: sz.touch }, !isPizza(p) && { opacity: 1 }]}>
            <Txt v="label">{other ? t(`Half ${p.name[0]}, half ${other.name[0]}`, `نصف ${p.name[1]} ونصف ${other.name[1]}`) : p.name[i]}</Txt>
            {p.variants.length > 1 && <Txt v="caption" c="textMuted">{size?.name[i]} {size?.sizeLabel}{isPizza(p) ? t(' · Change', ' · تعديل') : ''}</Txt>}
            {labels.slice(other ? 1 : 0).map((l) => <Txt key={l[0]} v="caption" c="textMuted">{l[i]}</Txt>)}
            {line.pick.removed.map((k) => <Txt key={k} v="caption" c="danger" w={700}>{t(`No ${nameOf(k)[0].toLowerCase()}`, `بدون ${nameOf(k)[1]}`)}</Txt>)}
          </Press>
          {halalFor(p, line.pick, other).status === 'NOT_HALAL' && <HalalMark halal={halalFor(p, line.pick, other)} size="short" />}
          <View style={[s.between, { flexWrap: 'wrap', gap: sp.x1, marginTop: sp.x1 }]}><Stepper qty={line.qty} name={p.name[i]} onChange={(n) => setQty(line.id, n)} /><Price minor={priceOf(world, line.pick) * line.qty} v="label" roll /></View>
        </View>
      </View>
      {missing[0] && <View style={{ gap: sp.x3, padding: sp.x3, borderRadius: rad.md, backgroundColor: c.dangerSoft }}>
        <Txt>{t(`We just ran out of ${missing[0][0]}.`, `نفد ${missing[0][1]} للتو.`)}</Txt>
        {swap && <Button kind="dark" style={{ minHeight: sz.touch, paddingHorizontal: sp.x4 }} title={t(`Swap for ${swap.name[0]}`, `استبدل بـ${swap.name[1]}`)} onPress={() => setMe((m) => ({ basket: m.basket.map((l) => (l.id === line.id ? { ...l, pick: { ...defaultPick(swap), size: swap.variants.some((v) => v.code === l.pick.size) ? l.pick.size : defaultPick(swap).size } } : l)) }))} />}
      </View>}
    </View>
  )
}
/** `done`: a finished order, on its receipt. The tax rate may have changed since, so only the sum is named. */
export function Totals({ q, delivery, done }: { q: Quote; delivery: boolean; done?: { takenOffMinor: number } }) {
  const { t, world } = useApp(), c = useColors(), vat = done ? t('VAT', 'الضريبة') : t(`VAT ${world.settings.taxPercent}%`, `الضريبة ${world.settings.taxPercent}%`)
  const row = (label: string, minor: number, o: { sign?: string; c?: ColorToken } = {}) => <View key={label} style={s.between}><Txt c={o.c ?? 'textMuted'}>{label}</Txt><View {...direction('ltr', { flexDirection: 'row', alignItems: 'center' })}>{o.sign && <Txt c={o.c}>{o.sign}</Txt>}<Price minor={minor} v="body" c={o.c ?? 'text'} /></View></View>
  return (
    <View style={{ gap: sp.x2 }}>
      {row(t('Subtotal', 'المجموع الفرعي'), q.subtotalMinor)}
      {q.discountMinor > 0 && row(t('Offers', 'العروض'), q.discountMinor, { sign: '−', c: 'success' })}
      {delivery && (q.deliveryFeeMinor ? row(t('Delivery', 'التوصيل'), q.deliveryFeeMinor) : <View style={s.between}><Txt c="textMuted">{t('Delivery', 'التوصيل')}</Txt><Txt c="success" w={700}>{t('Free', 'مجانًا')}</Txt></View>)}
      {q.taxMinor > 0 && row(vat, q.taxMinor)}
      {q.serviceChargeMinor > 0 && row(t('Service', 'الخدمة'), q.serviceChargeMinor)}
      {!!done?.takenOffMinor && row(t('Taken off', 'خصم من المطعم'), done.takenOffMinor, { sign: '−', c: 'success' })}
      {q.tipMinor > 0 && row(t('Tip, all of it for the team', 'إكرامية، كلها للفريق'), q.tipMinor)}
      <View style={{ height: 1, backgroundColor: c.border }} />
      <View style={s.between}><Txt v="title">{t('Total', 'المجموع')}</Txt><Price minor={q.totalMinor} roll /></View>
      {q.taxIncludedMinor > 0 && done && row(t('VAT in this total', 'الضريبة ضمن المجموع'), q.taxIncludedMinor)}
      {q.taxIncludedMinor > 0 && !done && <Txt v="caption" c="textMuted">{t(`VAT ${world.settings.taxPercent}% is already in the prices.`, `الأسعار تشمل الضريبة ${world.settings.taxPercent}%.`)}</Txt>}
    </View>
  )
}
