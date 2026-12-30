'use client'
import { PinPicker } from '@/ui/PinMap'
import { inDeliveryArea, type Point } from '@/lib/api'
import { useRef, useState } from 'react'
import { newId, orderTitle, quoteLines, toLbp, type Line, type Order } from '@/lib/api'
import { clock } from '@/lib/format'
import { useBusy, useLang, usePick, useSend, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { tillSource } from '@/office/floor-source'
import { live, methodName } from '@/orders/order'
import { DishRow } from '@/orders/Line'
import { ChangeAmount, DrawerDialog, PayDialog, useMyDrawer, useSeesExpected, type Due } from '@/orders/Pay'
import { addLine, Draft, ProductGrid } from '@/orders/PickSheet'
import { Bills } from '@/orders/TableOrders'
import { TableSheet } from '@/orders/TableSheet'
import { drawerExpected } from '@/lib/api'
import { Button, Chip, Empty, Field, Icon, Money, Segmented } from '@/ui'

type Tab = 'counter' | 'tables' | 'pickup' | 'delivery'
const running = (o: Order) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED', 'PAYMENT_FAILED'].includes(o.status)

export default function TillPage() { return <Connected make={tillSource}><Till /></Connected> }
function Till() {
  const t = useT(), w = useWorld(), drawer = useMyDrawer(), sees = useSeesExpected()
  const [tab, setTab] = useState<Tab>('counter'), [cash, setCash] = useState(false), [due, setDue] = useState<Due | null>(null), [table, setTable] = useState<{ id: string; pay: boolean } | null>(null)
  const pickup = w.orders.filter((o) => o.fulfilment === 'PICKUP' && running(o)), delivery = w.orders.filter((o) => o.fulfilment === 'DELIVERY' && running(o)), open = w.tables.filter((x) => x.sessionId)
  return (
    <div className="till">
      <div className="till-bar">
        <Segmented<Tab> label={t('Kind of order', 'نوع الطلب')} value={tab} onChange={setTab} options={[{ value: 'counter', label: t('Counter', 'الكاونتر') }, { value: 'tables', label: t('Tables', 'الطاولات'), count: open.length }, { value: 'pickup', label: t('Pickup', 'استلام'), count: pickup.length }, { value: 'delivery', label: t('Delivery', 'توصيل'), count: delivery.length }]} />
        <button type="button" className="drawer-btn" onClick={() => setCash(true)}><Icon name="till" size="lg" /><span><small>{!drawer ? t('Drawer closed', 'الدرج مغلق') : sees ? t('In my drawer', 'في درجي') : t('Drawer open', 'الدرج مفتوح')}</small>{!drawer ? <b>{t('Open it', 'افتحه')}</b> : sees ? <ChangeAmount cash={drawerExpected(drawer)} /> : <b>{t('Count or move cash', 'عدّ النقد أو انقله')}</b>}</span></button>
      </div>
      {tab === 'counter' && <Counter onPay={setDue} />}
      {tab === 'tables' && <Bills onOpen={(id, pay) => setTable({ id, pay })} />}
      {tab === 'pickup' && <Waiting orders={pickup} onPay={setDue} empty={t('No pickups waiting.', 'لا طلبات استلام.')} />}
      {tab === 'delivery' && <Waiting orders={delivery} onPay={setDue} empty={t('No deliveries running.', 'لا توصيلات جارية.')} />}
      {table && <TableSheet tableId={table.id} start={table.pay ? 'pay' : 'dishes'} onClose={() => setTable(null)} />}
      {due && <PayDialog due={due} onClose={() => setDue(null)} />}
      {cash && <DrawerDialog {...(drawer ? { drawer } : {})} onClose={() => setCash(false)} />}
    </div>
  )
}

const nobody = { name: '', phone: '', line1: '', area: '' }
function Counter({ onPay }: { onPay: (d: Due) => void }) {
  const t = useT(), w = useWorld(), post = useSend(), [busy, run] = useBusy()
  const [lines, setLines] = useState<Line[]>([]), [kind, setKind] = useState<'PICKUP' | 'DELIVERY'>('PICKUP'), [who, setWho] = useState(nobody), [pin, setPin] = useState<Point | undefined>()
  const bill = useRef<HTMLElement>(null), q = quoteLines(w, lines, { fulfilment: kind }), far = kind === 'DELIVERY', ready = lines.length > 0 && (!far || (who.name.trim() && who.phone.trim() && who.line1.trim() && pin && inDeliveryArea(w.settings, pin)))
  const send = () => run(async () => {
    const id = newId()
    const ok = await post({ type: 'staff.order', id, lines, fulfilment: kind, contact: { name: who.name.trim() || t('Counter', 'الكاونتر'), phone: who.phone.trim() }, ...(far ? { address: { id: newId(), label: 'Phone order', line1: who.line1.trim(), area: who.area.trim(), city: 'Beirut', inZone: true, ...pin } } : {}) }, far ? ['Sent to the kitchen. The rider collects the money.', 'أُرسل إلى المطبخ. السائق يحصّل المبلغ.'] : undefined)
    if (!ok) return
    setLines([]); setWho(nobody); setPin(undefined)
    // The number and the price are in the order itself by now.
    if (!far) onPay({ title: '', minor: 0, orderId: id })
  })
  const row = (label: string, minor: number) => minor !== 0 && <div className="row between"><span className="muted">{label}</span><Money minor={minor} /></div>
  const f = (k: keyof typeof who) => ({ value: who[k], onChange: (e: { target: { value: string } }) => setWho({ ...who, [k]: e.target.value }) })
  return (
    <div className="counter">
      <ProductGrid onAdd={(l) => setLines((v) => addLine(v, l))} />
      {/* On a narrow screen the order is below all dishes, so nobody would see that something was added. */}
      {lines.length > 0 && <Button tone="primary" className="to-bill" end={<Money minor={q.totalMinor} />} onClick={() => bill.current?.scrollIntoView({ block: 'start' })}>{t('See the order', 'عرض الطلب')} · {lines.reduce((n, l) => n + l.qty, 0)}</Button>}
      <aside ref={bill} className="card bill">
        <Segmented label={t('How', 'الطريقة')} value={kind} onChange={setKind} options={[{ value: 'PICKUP', label: t('Take away', 'سفري') }, { value: 'DELIVERY', label: t('By phone, to deliver', 'هاتفي للتوصيل') }]} />
        {far ? <div className="stack-s"><div className="two"><Field label={t('Name', 'الاسم')} {...f('name')} /><Field label={t('Phone', 'الهاتف')} type="tel" dir="ltr" {...f('phone')} /></div><Field label={t('Building and floor', 'المبنى والطابق')} {...f('line1')} /><PinPicker {...(pin ? { at: pin } : {})} onPick={setPin} area={who.area} onArea={(area) => setWho({ ...who, area })} /></div> : <Field label={t('Name to call out (optional)', 'الاسم للنداء (اختياري)')} {...f('name')} />}
        {lines.length ? <Draft lines={lines} onChange={setLines} /> : <Empty icon="slice" title={t('Tap a dish to start.', 'اضغط على طبق للبدء.')} />}
        {lines.length > 0 && <div className="sums">{row(t('Subtotal', 'المجموع الفرعي'), q.subtotalMinor)}{row(t('Discount', 'الخصم'), -q.discountMinor)}{row(t('Delivery', 'التوصيل'), q.deliveryFeeMinor)}{row(t('Tax', 'الضريبة'), q.taxMinor)}<div className="row between total"><span>{t('Total', 'المجموع')}</span><Money minor={q.totalMinor} /></div><div className="row between muted"><span /><Money minor={toLbp(q.totalMinor, w.settings.rate)} currency={w.settings.secondCurrency} /></div></div>}
        <Button tone="primary" wide disabled={!ready || busy} onClick={send}>{far ? t('Send to the kitchen', 'أرسل إلى المطبخ') : t('Send and take payment', 'أرسل واستلم الدفع')}</Button>
        {lines.length > 0 && <Button wide onClick={() => setLines([])}>{t('Start over', 'ابدأ من جديد')}</Button>}
      </aside>
    </div>
  )
}

function Waiting({ orders, onPay, empty }: { orders: Order[]; onPay: (d: Due) => void; empty: string }) {
  const t = useT(), say = usePick(), send = useSend(), [busy, run] = useBusy(), [lang] = useLang()
  if (!orders.length) return <Empty icon="bag" title={empty} />
  return <div className="cards">{orders.map((o) => {
    const paid = o.payment.status === 'CAPTURED'
    return (
      <article key={o.id} className="card">
        <header className="row between"><div><h2>{o.contact.name}</h2><p className="muted small"><span className="num">#{o.number}</span> · {clock(o.createdAt, lang)}</p></div><Chip tone={o.status === 'READY' ? 'good' : 'plain'}>{say(orderTitle(o))}</Chip></header>
        <ul>{live(o).map((l) => <DishRow key={l.id} l={l} />)}</ul>
        <div className="row between total"><span>{paid ? <Chip tone="good" icon="check">{t('Paid', 'مدفوع')}</Chip> : <Chip tone="warn">{say(methodName[o.payment.method])}</Chip>}</span><Money minor={o.quote.totalMinor} /></div>
        {!paid && o.fulfilment === 'PICKUP' && o.status !== 'PENDING' && <Button tone="primary" onClick={() => onPay({ title: t(`Order ${o.number}`, `الطلب ${o.number}`), minor: o.quote.totalMinor, orderId: o.id })}>{t('Take payment', 'استلم الدفع')}</Button>}
        {paid && o.fulfilment === 'PICKUP' && o.status === 'READY' && <Button tone="dark" icon="check" disabled={busy} onClick={() => run(() => send({ type: 'order.handover', id: o.id }, [`Order ${o.number} collected.`, `سُلّم الطلب ${o.number}.`]))}>{t('Hand it over', 'سلّم الطلب')}</Button>}
      </article>
    )
  })}</div>
}
