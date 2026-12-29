import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { branchName, isOpen, newId, pointOf, type Method, type Result } from '@hbz/fixtures'
import { moneyInText } from '@hbz/shared'
import { BranchRow, BranchSheet } from '../src/branch/BranchRow'
import { AddressPicker } from '../src/me/addresses'
import { nearest } from '../src/branch/pick'
import { MapCredit, StillMap } from '../src/map/Map'
import { labelOf, reaches, wayTo } from '../src/map/places'
import { SignIn } from '../src/me/SignIn'
import { wordsFor } from '../src/order/errors'
import { OrderLineRow, Totals } from '../src/order/Lines'
import { TipPicker, useQuote } from '../src/order/OrderSheet'
import { useApp } from '../src/state/app'
import { Button, Field, Press } from '../src/ui/controls'
import { Icon, type IconName } from '../src/ui/Icon'
import { Card, Empty, Page } from '../src/ui/layout'
import { rad, s, sp, sz, Txt, useColors, useScale } from '../src/ui/theme'

type Bad = Extract<Result, { ok: false }>
const HALF_HOUR = 30 * 60_000
/** One page: where, when, how to pay, total, button. The last choices are filled in. */
export default function Checkout() {
  const { t, lang, all, world, me, setMe, dispatch, address } = useApp(), c = useColors(), k = useScale(), router = useRouter(), q = useQuote()
  const [note, setNote] = useState(''), [picking, setPicking] = useState(false), [choosing, setChoosing] = useState(false), [bad, setBad] = useState<Bad | null>(null), [busy, setBusy] = useState(false)
  const back = () => (router.canGoBack() ? router.back() : router.replace('/menu'))
  const delivery = me.fulfilment === 'DELIVERY', open = isOpen(world), scheduled = me.scheduledFor && me.scheduledFor > Date.now() ? me.scheduledFor : undefined
  // The total the customer has agreed to. It follows their own choices, never a silent price change.
  const own = JSON.stringify([me.basket, me.tipMinor, me.code, me.fulfilment, world.branch])
  const [agreed, setAgreed] = useState({ own, total: q.totalMinor })
  const expected = agreed.own === own ? agreed.total : q.totalMinor
  if (agreed.own !== own) setAgreed({ own, total: q.totalMinor })
  const slots = useMemo(() => { const from = Math.ceil((Date.now() + 45 * 60_000) / HALF_HOUR) * HALF_HOUR; return Array.from({ length: 8 }, (_, i) => from + i * HALF_HOUR) }, [])
  const clock = (ms: number) => new Date(ms).toLocaleTimeString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
  if (!me.basket.length && !busy) return <Page title={t('Checkout', 'إتمام الطلب')} onBack={back}><Empty title={t('Nothing here yet', 'لا شيء هنا بعد')} text={t('Pick a pizza first, then come back.', 'اختر بيتزا أولًا ثم عد إلى هنا.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={() => router.replace('/menu')} /></Page>
  if (!me.signedIn) return <Page key="who" title={t('Who is this for?', 'لمن الطلب؟')} onBack={back}><SignIn /></Page>

  const methods: [Method, IconName, string, string][] = [
    ['WHISH', 'whish', t('Whish Money', 'ويش موني'), t('Opens Whish to pay (test version, no real money)', 'يفتح ويش للدفع (نسخة تجريبية بلا مال حقيقي)')],
    ...(world.settings.whishQr ? [['WHISH_QR', 'qr', t('Whish QR code', 'رمز ويش'), t('Scan our code in your Whish app. We confirm it by hand.', 'امسح الرمز في تطبيق ويش ونؤكد الدفع يدويًا.')] as [Method, IconName, string, string]] : []),
    [delivery ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP', 'cash', delivery ? t('Cash to the rider', 'نقدًا للسائق') : t('Cash at the counter', 'نقدًا عند الاستلام'), t('Dollars or Lebanese pounds', 'بالدولار أو الليرة اللبنانية')],
  ]
  const method = methods.some((m) => m[0] === me.method) ? me.method : methods[methods.length - 1]?.[0] ?? 'CASH_ON_DELIVERY'
  const cash = method.startsWith('CASH'), overLimit = cash && delivery && q.totalMinor > world.settings.codLimitMinor
  const spot = pointOf(address), noPin = delivery && !!address && !spot
  const place = (total = expected) => {
    if (noPin) { setPicking(true); return }
    const id = newId()
    setBusy(true); setBad(null)
    const r = dispatch({ type: 'order.place', id, lines: me.basket, fulfilment: me.fulfilment, contact: { name: me.contact.name, phone: me.contact.phone }, ...(delivery && address ? { address } : {}), ...(note.trim() ? { note: note.trim() } : {}), method, tipMinor: me.tipMinor, ...(me.code ? { code: me.code } : {}), expectedTotalMinor: total, ...(scheduled ? { scheduledFor: scheduled } : {}) })
    if (!r.ok) { setBusy(false); setBad(r); return }
    setMe((m) => ({ orders: [id, ...m.orders], method }))
    router.replace(cash ? `/order/${id}` : `/pay/${id}`)
    // The basket is emptied only once the order exists.
    setTimeout(() => setMe({ basket: [], code: '', tipMinor: 0, scheduledFor: undefined }), 300)
  }
  const from = all.branches.length > 1 ? branchName(all, world.branch)[lang === 'ar' ? 1 : 0] : '', reached = !!address && reaches(all, address)
  const words = bad && wordsFor(bad, world, lang)[lang === 'ar' ? 1 : 0]
  const footer = (
    <View style={{ gap: sp.x3 }}>
      {words && bad && <View accessibilityLiveRegion="assertive" style={[s.wrap, { alignItems: 'center', gap: sp.x3, padding: sp.x3, borderRadius: rad.md, backgroundColor: c.dangerSoft }]}>
        <View style={[s.row, { gap: sp.x3, flexGrow: 1, flexShrink: 1, flexBasis: 170 * k }]}><Icon name="warning" color={c.danger} /><Txt style={s.fill}>{words}</Txt></View>
        {bad.code === 'OUT_OF_ZONE' && <Small title={t('Pick it up', 'استلمه بنفسك')} onPress={() => { setMe({ fulfilment: 'PICKUP' }); setBad(null); setChoosing(true) }} />}
        {bad.code === 'BELOW_MINIMUM' && <Small title={t('Back to menu', 'العودة إلى القائمة')} onPress={() => router.replace('/menu')} />}
        {bad.code === 'BRANCH_CLOSED' && <Small title={t('Schedule', 'جدولة')} onPress={() => { setMe({ scheduledFor: slots[0] }); setBad(null) }} />}
        {bad.code === 'COUPON_INVALID' && <Small title={t('Remove it', 'أزله')} onPress={() => { setMe({ code: '' }); setBad(null) }} />}
      </View>}
      <Button title={overLimit ? t('Too much for cash, pick another way', 'المبلغ كبير للدفع نقدًا، اختر طريقة أخرى') : bad?.code === 'PRICE_CHANGED' ? t(`Order for ${moneyInText(q.totalMinor, world.settings.currency, lang)}`, `اطلب بـ ${moneyInText(q.totalMinor, world.settings.currency, lang)}`) : cash ? t('Place order', 'أكد الطلب') : t('Continue to pay', 'تابع إلى الدفع')}
        price={overLimit || bad?.code === 'PRICE_CHANGED' ? undefined : expected} loading={busy} disabled={overLimit || (delivery && (!address || (!noPin && !reached)))} onPress={() => { if (bad?.code === 'PRICE_CHANGED') { setAgreed({ own, total: q.totalMinor }); place(q.totalMinor) } else place() }} />
    </View>
  )
  return (
    <Page key="checkout" title={t('Checkout', 'إتمام الطلب')} onBack={back} footer={footer}>
      <View accessibilityRole="radiogroup" style={[s.row, { padding: sp.x1, borderRadius: rad.full, backgroundColor: c.peach }]}>
        {([['DELIVERY', 'scooter', t('Delivery', 'توصيل')], ['PICKUP', 'bag', t('Pickup', 'استلام')]] as const).map(([k, icon, label]) => { const on = me.fulfilment === k; return <View key={k} style={s.fill}><Press role="radio" checked={on} label={label} onPress={() => { setMe({ fulfilment: k }); setBad(null) }} style={[s.row, { justifyContent: 'center', gap: sp.x2, height: sz.touch, borderRadius: rad.full, backgroundColor: on ? c.brand : 'transparent' }]}><Icon name={icon} color={on ? c.onBrand : c.text} /><Txt v="label" c={on ? 'onBrand' : 'text'}>{label}</Txt></Press></View> })}
      </View>
      {delivery ? (
        <Card>
          <Press label={t('Change the address', 'غيّر العنوان')} onPress={() => setPicking(true)} style={[s.row, { gap: sp.x3 }]}><Icon name="pin" color={c.brandInk} size={24} /><View style={s.fill}><Txt v="label">{address ? labelOf(address.label, t) : t('Add your address', 'أضف عنوانك')}</Txt>{address && <Txt c="textMuted">{wayTo(address, t)}</Txt>}{address?.instructions && <Txt v="caption" c="textMuted">{address.instructions}</Txt>}</View><Txt v="label" c="brandInk">{address ? t('Change', 'تغيير') : t('Add', 'أضف')}</Txt></Press>
          {spot && <View style={{ gap: sp.x1 }}><StillMap at={spot} height={sz.heroM / 2} off={world.demo.screen === 'offline'} /><MapCredit style={{ paddingHorizontal: 0 }} /></View>}
          {noPin && <View style={{ gap: sp.x2 }}><Txt v="caption">{t('The rider needs the exact place. Show it once and we remember it.', 'يحتاج السائق إلى المكان بالضبط. حدده مرة واحدة وسنتذكره.')}</Txt><Button kind="dark" icon="pin" title={t('Show it on the map', 'حدده على الخريطة')} onPress={() => setPicking(true)} style={{ minHeight: sz.touch }} /></View>}
          {address && !reached && <View style={{ gap: sp.x3 }}><View accessibilityLiveRegion="polite" style={[s.row, { gap: sp.x2 }]}><Icon name="warning" size={18} color={c.danger} /><Txt style={s.fill}>{all.branches.length > 1 ? t('None of our restaurants delivers there yet. You can pick it up instead.', 'لا يوصل أي من مطاعمنا إلى هذا العنوان بعد. يمكنك الاستلام بدلًا من ذلك.') : t('We do not deliver there yet. Pickup works.', 'لا نوصل إلى هذا العنوان بعد. يمكنك الاستلام.')}</Txt></View><Button kind="dark" icon="bag" title={t('Pick it up', 'استلمه بنفسك')} onPress={() => { setMe({ fulfilment: 'PICKUP' }); setBad(null); setChoosing(true) }} style={{ minHeight: sz.touch }} /></View>}
          {reached && !!from && <View style={[s.row, { gap: sp.x2 }]}><Icon name="oven" size={18} color={c.brandInk} /><Txt v="caption" c="textMuted" style={s.fill}>{t(`Made and brought by our ${from} branch`, `يحضّره ويوصله فرع ${from}`)}</Txt></View>}
        </Card>
      ) : <Card><BranchRow /></Card>}
      <View style={{ gap: sp.x2 }}>
        <Txt v="label">{t('When', 'متى')}</Txt>
        <View accessibilityRole="radiogroup" style={[s.wrap, { gap: sp.x2 }]}>
          {open && <Chip on={!scheduled} title={t(`Now, ${world.settings.prepMin + (delivery ? 5 : 0)}–${world.settings.prepMin + 10} min`, `الآن، ${world.settings.prepMin + (delivery ? 5 : 0)}–${world.settings.prepMin + 10} دقيقة`)} onPress={() => setMe({ scheduledFor: undefined })} />}
          {slots.map((x) => <Chip key={x} on={scheduled === x} title={clock(x)} onPress={() => { setMe({ scheduledFor: x }); setBad(null) }} />)}
        </View>
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: sp.x2 }}>
        <Txt v="label">{t('Pay with', 'الدفع')}</Txt>
        {methods.map(([k, icon, title, text]) => { const on = method === k; return <Press key={k} role="radio" checked={on} label={title} onPress={() => { setMe({ method: k }); setBad(null) }} style={[s.row, { gap: sp.x3, padding: sp.x4, borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }]}><Icon name={icon} size={26} color={c.brandInk} /><View style={s.fill}><Txt v="label">{title}</Txt><Txt v="caption" c="textMuted">{text}</Txt></View><View style={[s.center, { width: sp.x6, height: sp.x6, borderRadius: rad.full, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: on ? c.brand : 'transparent' }]}>{on && <Icon name="check" size={14} stroke={3} color={c.onBrand} />}</View></Press> })}
      </View>
      <Field label={t('Note for the kitchen', 'ملاحظة للمطبخ')} value={note} onChangeText={setNote} maxLength={200} multiline placeholder={t('Well done, please', 'محمّصة جيدًا من فضلكم')} />
      <Card tone="surface">{me.basket.map((l) => <OrderLineRow key={l.id} line={l} />)}</Card>
      <TipPicker />
      <Totals q={q} delivery={delivery} />
      <BranchSheet open={choosing && nearest(all).length > 1} onClose={() => setChoosing(false)} />
      <AddressPicker pin={noPin ? address : undefined} open={picking} onClose={() => { setPicking(false); setBad(null) }} />
    </Page>
  )
}
const Small = ({ title, onPress }: { title: string; onPress: () => void }) => <Button kind="dark" title={title} onPress={onPress} style={{ minHeight: sz.touch, paddingHorizontal: sp.x4 }} />
function Chip({ on, title, onPress }: { on: boolean; title: string; onPress: () => void }) {
  const c = useColors()
  return <Press role="radio" checked={on} label={title} onPress={onPress} style={[s.center, { minHeight: sz.touch, paddingHorizontal: sp.x4, borderRadius: rad.full, borderWidth: on ? 2 : 1, borderColor: on ? c.brandInk : c.border, backgroundColor: on ? c.peach : c.surfaceRaised }]}><Txt v="label">{title}</Txt></Press>
}
