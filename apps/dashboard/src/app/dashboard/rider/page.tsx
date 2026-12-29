'use client'
import { AddressMap } from '@/ui/PinMap'
import { useState } from 'react'
import { toLbp, type Order } from '@/lib/api'
import { followedOrder, useFollowed } from '@/lib/follow'
import { isToday, minutesSince } from '@/lib/format'
import { useAct, useMe, useNow, useT, useWorld } from '@/lib/store'
import { live } from '@/orders/order'
import { DishRow } from '@/orders/Line'
import { ShiftButton } from '@/shell/Shell'
import { Button, Chip, cx, Dialog, Empty, Field, Icon, Money, ReasonDialog } from '@/ui'

export default function Rider() {
  const t = useT(), w = useWorld(), me = useMe(), now = useNow()
  const mine = w.orders.filter((o) => o.delivery?.riderId === me?.id && ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status)).sort((a, b) => Number(b.id === followedOrder()) - Number(a.id === followedOrder()) || Number(b.status === 'OUT_FOR_DELIVERY') - Number(a.status === 'OUT_FOR_DELIVERY') || a.dueAt - b.dueAt)
  const done = w.orders.filter((o) => o.delivery?.riderId === me?.id && o.status === 'DELIVERED' && isToday(o.history.at(-1)?.at ?? 0, now)), cash = done.filter((o) => o.payment.method === 'CASH_ON_DELIVERY').reduce((a, o) => a + o.quote.totalMinor, 0)
  return (
    <div className="rider">
      {mine.length ? mine.map((o) => <Trip key={o.id} o={o} />) : <Empty mascot title={t('No deliveries for you right now.', 'لا توصيلات لك الآن.')} />}
      <div className="card"><div className="row between"><span className="label">{t('Delivered today', 'وصّلت اليوم')}</span><b className="num">{done.length}</b></div><div className="row between"><span className="label">{t('Cash to hand in', 'نقد لتسليمه')}</span><Money minor={cash} className="label" /></div></div>
      <ShiftButton />
    </div>
  )
}

function Trip({ o }: { o: Order }) {
  const t = useT(), w = useWorld(), act = useAct(), now = useNow(), [ask, setAsk] = useState<'code' | 'fail' | null>(null), [code, setCode] = useState('')
  const follow = useFollowed<HTMLElement>(o.id, o.status)
  const cash = o.payment.status !== 'CAPTURED', out = o.status === 'OUT_FOR_DELIVERY', here = o.delivery?.status === 'ARRIVED'
  const where = [o.address?.line1, o.address?.area, o.address?.city].filter(Boolean).join(', ')
  return (
    <article ref={follow.ref} className={cx('card trip', follow.on && 'is-followed')}>
      <header className="row between"><Chip tone={out ? 'brand' : o.status === 'READY' ? 'good' : 'plain'}>{here ? t('At the door', 'عند الباب') : out ? t('On the way', 'في الطريق') : o.status === 'READY' ? t('Ready to pick up', 'جاهز للأخذ') : t('Still cooking', 'قيد التحضير')}</Chip><span className="muted small"><span className="num">#{o.number}</span> · {minutesSince(o.createdAt, now)} {t('min', 'د')}</span></header>
      <div><h2>{o.contact.name}</h2><p className="where">{where}</p>{o.address?.instructions && <p className="label"><bdi>“{o.address.instructions}”</bdi></p>}{o.note && <p className="label"><bdi>“{o.note}”</bdi></p>}</div>
      {o.address && <AddressMap address={o.address} />}<a className="btn btn-quiet" href={`tel:${o.contact.phone.replace(/\s/g, '')}`}><Icon name="phone" />{t('Call', 'اتصل')}</a>
      {cash ? <div className="collect"><span>{t('Collect in cash', 'حصّل نقدًا')}</span><Money minor={o.quote.totalMinor} /><Money minor={toLbp(o.quote.totalMinor, w.settings.rate)} currency={w.settings.secondCurrency} className="small" /></div> : <p className="paid"><Icon name="check" />{t('Already paid. Collect nothing.', 'مدفوع. لا تحصّل شيئًا.')}</p>}
      <details><summary>{t('In the bag', 'في الكيس')}: <span className="num">{live(o).reduce((a, l) => a + l.qty, 0)}</span></summary><ul>{live(o).map((l) => <DishRow key={l.id} l={l} price={false} />)}</ul></details>
      {o.status === 'READY' && <Button wide tone="primary" onClick={() => act({ type: 'delivery.step', orderId: o.id, step: 'PICKED_UP' }, ['Drive safely.', 'قُد بأمان.'])}>{t('Picked up', 'أخذت الطلب')}</Button>}
      {out && !here && <Button wide tone="primary" onClick={() => act({ type: 'delivery.step', orderId: o.id, step: 'ARRIVED' }, ['They know you are here.', 'علموا بوصولك.'])}>{t('I am here', 'وصلت')}</Button>}
      {here && <Button wide tone="primary" onClick={() => setAsk('code')}>{t('Hand it over', 'سلّم الطلب')}</Button>}
      {out && <Button wide onClick={() => setAsk('fail')}>{t('I cannot deliver this', 'لا أستطيع التوصيل')}</Button>}
      {ask === 'code' && <Dialog title={t('Ask for their 4 digits', 'اطلب الأرقام الأربعة')} sub={t('The customer sees them in the app.', 'يراها الزبون في التطبيق.')} onClose={() => { setAsk(null); setCode('') }} footer={<Button tone="primary" disabled={code.length !== 4} onClick={() => { if (act({ type: 'delivery.step', orderId: o.id, step: 'DELIVERED', code }, [`Order ${o.number} delivered.`, `وصل الطلب ${o.number}.`])) setAsk(null); else setCode('') }}>{t('Delivered', 'تم التوصيل')}</Button>}>
        <Field className="code" label={t('Code', 'الرمز')} inputMode="numeric" autoComplete="off" dir="ltr" maxLength={4} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} hint={t(`Demo: the code is ${o.delivery?.code ?? ''}`, `تجريبي: الرمز هو ${o.delivery?.code ?? ''}`)} />
        {cash && <p className="note note-warn"><Icon name="money" /><span>{t('Take the cash first:', 'استلم النقد أولًا:')} <Money minor={o.quote.totalMinor} /></span></p>}
      </Dialog>}
      {ask === 'fail' && <ReasonDialog title={t(`Bring order ${o.number} back?`, `إعادة الطلب ${o.number}؟`)} effect={t(`Order ${o.number} for ${o.contact.name} is cancelled and you bring the food back.`, `سيُلغى الطلب ${o.number} الخاص بـ${o.contact.name} وتعيد الطعام.`)} action={t('Cancel and go back', 'ألغِ وعُد')} reasons={[['Nobody opens', 'لا أحد يفتح'], ['Wrong address', 'عنوان خاطئ'], ['They refused it', 'رفضوا الطلب']]} onClose={() => setAsk(null)} onConfirm={(reason) => act({ type: 'delivery.step', orderId: o.id, step: 'FAILED', reason }, [`Order ${o.number} cancelled.`, `أُلغي الطلب ${o.number}.`])} />}
    </article>
  )
}
