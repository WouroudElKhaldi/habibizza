'use client'
import { AddressMap } from '@/ui/PinMap'
import { useEffect, useState } from 'react'
import { isOpen, orderTitle, worksIn, type Order, type Text } from '@/lib/api'
import { followedOrder, useFollowed } from '@/lib/follow'
import { clock, countdown, dayClock } from '@/lib/format'
import { useCan, useLang, useMoney, useNow, usePick, useSend, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { deskSource } from '@/office/work-source'
import { fulfilmentIcon, live, methodName, slowest, whereTo } from '@/orders/order'
import { DishRow } from '@/orders/Line'
import { Button, Chip, cx, Dialog, Icon, Money, ReasonDialog, Segmented } from '@/ui'

const columns: { key: string; name: Text; has: (o: Order) => boolean; empty: Text }[] = [
  { key: 'new', name: ['New', 'جديد'], has: (o) => o.status === 'PENDING', empty: ['No new orders', 'لا طلبات جديدة'] },
  { key: 'prep', name: ['Preparing', 'قيد التحضير'], has: (o) => o.status === 'CONFIRMED' || o.status === 'PREPARING', empty: ['Nothing cooking', 'لا شيء قيد الطهي'] },
  { key: 'ready', name: ['Ready', 'جاهز'], has: (o) => o.status === 'READY', empty: ['Nothing waiting', 'لا شيء ينتظر'] },
  { key: 'way', name: ['On the way', 'في الطريق'], has: (o) => o.status === 'OUT_FOR_DELIVERY', empty: ['No rider is out', 'لا سائق في الطريق'] },
]
export default function DeskPage() { return <Connected make={deskSource}><Desk /></Connected> }
function Desk() {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow(), [col, setCol] = useState('new')
  const orders = w.orders.filter((o) => o.fulfilment !== 'DINE_IN').sort((a, b) => Number(b.id === followedOrder()) - Number(a.id === followedOrder()) || a.createdAt - b.createdAt)
  const mine = orders.find((o) => o.id === followedOrder()), state = mine && columns.find((c) => c.has(mine))?.key
  useEffect(() => { if (state) setCol(state) }, [state])
  return (
    <div className="desk">
      {!isOpen(w, now || Date.now()) && <p className="note note-warn"><Icon name="alert" />{t('Closed for new orders right now.', 'لا نستقبل طلبات جديدة الآن.')}</p>}
      <div className="desk-tabs"><Segmented label={t('State', 'الحالة')} value={col} onChange={setCol} options={columns.map((c) => ({ value: c.key, label: say(c.name), count: orders.filter(c.has).length }))} /></div>
      <div className="desk-board">{columns.map((c) => { const list = orders.filter(c.has); return (
        <section key={c.key} className={cx('desk-col', c.key === col && 'is-on')} aria-label={say(c.name)}><h2>{say(c.name)} <span className="num muted">{list.length}</span></h2>{list.length ? list.map((o) => <OrderCard key={o.id} o={o} now={now} />) : <p className="desk-none">{say(c.empty)}</p>}</section>
      ) })}</div>
    </div>
  )
}

function OrderCard({ o, now }: { o: Order; now: number }) {
  const t = useT(), say = usePick(), [lang] = useLang(), w = useWorld(), send = useSend(), [busy, setBusy] = useState(false), can = useCan(), money = useMoney()
  const act: typeof send = async (...a) => { setBusy(true); try { return await send(...a) } finally { setBusy(false) } }
  const [minutes, setMinutes] = useState(w.settings.prepMin), [ask, setAsk] = useState<'no' | 'stop' | null>(null), [rider, setRider] = useState(false), [map, setMap] = useState(false)
  const left = o.createdAt + w.settings.autoRejectMin * 60_000 - now, late = Math.ceil((o.dueAt - now) / 60_000) < 0 && ['CONFIRMED', 'PREPARING'].includes(o.status)
  const paid = o.payment.status === 'CAPTURED', paying = o.payment.status === 'PENDING', who = w.staff.find((s) => s.id === o.delivery?.riderId)
  const follow = useFollowed<HTMLElement>(o.id, o.status)
  const riders = w.staff.filter((s) => s.status === 'ACTIVE' && worksIn(s, w.branch) && s.roleIds.some((r) => w.roles.find((x) => x.id === r)?.home === 'RIDER'))
  const refund = paid ? t(` ${money(o.quote.totalMinor)} goes back to them.`, ` سيُعاد مبلغ ${money(o.quote.totalMinor)} إلى الزبون.`) : ''
  return (
    <article ref={follow.ref} className={cx('card order', late && 'is-late', follow.on && 'is-followed')}>
      <header className="row"><Icon name={fulfilmentIcon[o.fulfilment]} size="lg" /><div className="grow"><h3>{o.contact.name}</h3><p className="small muted"><span className="num">#{o.number}</span> · {whereTo(o, t)} · {clock(o.createdAt, lang)}</p></div>
        {o.status === 'PENDING' && o.source === 'APP' ? <span className={cx('count-down num', left < 120_000 && 'is-short')} title={t('Refused automatically after this', 'يُرفض تلقائيًا بعد هذا الوقت')}><Icon name="clock" size="sm" />{left > 0 ? countdown(left) : t('Answer now', 'أجب الآن')}</span> : late ? <Chip tone="bad">{t('Late', 'متأخر')}</Chip> : <Chip>{say(orderTitle(o))}</Chip>}</header>
      {o.scheduledFor && <Chip tone="info" icon="clock">{t('For', 'موعد')} {dayClock(o.scheduledFor, lang)}</Chip>}
      <ul>{live(o).map((l) => <DishRow key={l.id} l={l} price={false} stage={o.status === 'PREPARING'} />)}</ul>
      {o.address && <details onToggle={(e) => setMap(e.currentTarget.open)}><summary>{o.address.line1}, {o.address.area}</summary>{map && <AddressMap address={o.address} />}</details>}
      {o.note && <p className="label"><bdi>“{o.note}”</bdi></p>}
      <div className="row between"><Chip tone={paid ? 'good' : 'warn'}>{paid ? t('Paid', 'مدفوع') : say(methodName[o.payment.method])}</Chip><Money minor={o.quote.totalMinor} className="label" /></div>
      {o.status === 'PENDING' && (paying ? (
        o.payment.method === 'WHISH_QR' && can('payments.take') ? <Button tone="primary" icon="check" disabled={busy} onClick={() => void act({ type: 'qr.confirm', orderId: o.id }, ['Payment confirmed.', 'تم تأكيد الدفع.'])}>{t(`I see ${money(o.quote.totalMinor)} on our Whish`, `أرى ${money(o.quote.totalMinor)} في حساب ويش`)}</Button> : <p className="note">{t('Waiting for their payment.', 'بانتظار الدفع.')}</p>
      ) : (
        <><fieldset><legend>{t('Ready in', 'جاهز خلال')}</legend><Segmented label={t('Minutes', 'الدقائق')} value={minutes} onChange={setMinutes} options={[...new Set([15, w.settings.prepMin, 30, 45])].sort((a, b) => a - b).map((value) => ({ value, label: <span className="num">{value}</span> }))} /></fieldset>
          <div className="row"><Button tone="primary" className="grow" disabled={busy} onClick={() => void act({ type: 'order.accept', id: o.id, minutes }, [`Order ${o.number} accepted.`, `قُبل الطلب ${o.number}.`])}>{t('Accept', 'اقبل')}</Button><Button onClick={() => setAsk('no')}>{t('Refuse', 'ارفض')}</Button></div></>
      ))}
      {o.delivery && ['CONFIRMED', 'PREPARING', 'READY'].includes(o.status) && can('deliveries.assign') && <Button tone={who || o.status !== 'READY' ? 'quiet' : 'primary'} icon="scooter" onClick={() => setRider(true)}>{who?.name ?? o.delivery.riderName ?? t('Choose a rider', 'اختر سائقًا')}</Button>}
      {o.status === 'OUT_FOR_DELIVERY' && <p className="row"><Icon name="scooter" />{who?.name ?? o.delivery?.riderName}{o.delivery?.status === 'ARRIVED' && <Chip tone="info">{t('at the door', 'عند الباب')}</Chip>}</p>}
      {o.status === 'READY' && o.fulfilment === 'PICKUP' && (paid ? <Button tone="primary" disabled={busy} onClick={() => void act({ type: 'order.handover', id: o.id }, [`Order ${o.number} collected.`, `سُلّم الطلب ${o.number}.`])}>{t('Hand it over', 'سلّم الطلب')}</Button> : <p className="note">{t('They pay at the till first.', 'الدفع عند الصندوق أولًا.')}</p>)}
      {['CONFIRMED', 'PREPARING', 'READY'].includes(o.status) && can('orders.cancel') && <Button small onClick={() => setAsk('stop')}>{t('Cancel order', 'ألغِ الطلب')}</Button>}
      {ask === 'no' && <ReasonDialog title={t(`Refuse order ${o.number}?`, `رفض الطلب ${o.number}؟`)} effect={t(`${o.contact.name} is told that we cannot make it, with your reason.`, `سيُبلَّغ ${o.contact.name} بأننا لا نستطيع تحضيره مع السبب.`) + refund} action={t(`Refuse order ${o.number}`, `رفض الطلب ${o.number}`)} reasons={[['The kitchen is too busy', 'المطبخ مزدحم جدًا'], ['Something ran out', 'نفد أحد المكونات'], ['We are closing', 'نحن على وشك الإغلاق']]} onClose={() => setAsk(null)} onConfirm={(reason) => act({ type: 'order.reject', id: o.id, reason }, [`Order ${o.number} refused.`, `رُفض الطلب ${o.number}.`])} />}
      {ask === 'stop' && <ReasonDialog title={t(`Cancel order ${o.number}?`, `إلغاء الطلب ${o.number}؟`)} effect={(slowest(o) === 'QUEUED' ? t(`The kitchen stops order ${o.number} for ${o.contact.name}.`, `سيوقف المطبخ الطلب ${o.number} الخاص بـ${o.contact.name}.`) : t(`Order ${o.number} for ${o.contact.name} is already being made. The food is lost.`, `الطلب ${o.number} الخاص بـ${o.contact.name} قيد التحضير، وسيضيع الطعام.`)) + refund} action={t(`Cancel order ${o.number}`, `إلغاء الطلب ${o.number}`)} reasons={[['Customer asked', 'طلب الزبون ذلك'], ['Cannot reach the customer', 'تعذّر الوصول إلى الزبون'], ['Kitchen problem', 'مشكلة في المطبخ']]} onClose={() => setAsk(null)} onConfirm={(reason) => act({ type: 'order.stop', id: o.id, reason }, [`Order ${o.number} cancelled.`, `أُلغي الطلب ${o.number}.`])} />}
      {rider && <Dialog title={t(`Who takes order ${o.number}?`, `من يوصل الطلب ${o.number}؟`)} onClose={() => setRider(false)}><div className="stack-s">{riders.map((r) => { const has = w.orders.filter((x) => x.delivery?.riderId === r.id && ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(x.status)).length; return <Button key={r.id} wide tone={who?.id === r.id ? 'dark' : 'quiet'} icon="scooter" end={<span className="small">{has ? t(`${has} running`, `${has} جارية`) : r.onShift ? t('free', 'متاح') : t('not on shift', 'خارج الدوام')}</span>} disabled={busy} onClick={async () => { if (await act({ type: 'delivery.assign', orderId: o.id, riderId: r.id }, [`${r.name} takes order ${o.number}.`, `${r.name} يوصل الطلب ${o.number}.`])) setRider(false) }}>{r.name}</Button> })}</div></Dialog>}
    </article>
  )
}
