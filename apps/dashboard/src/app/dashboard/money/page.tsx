'use client'
import { useState } from 'react'
import { drawerExpected, matches, type Payment, type Refund, type Text } from '@/lib/api'
import { Connected } from '@/lib/connect'
import { dayClock, payName, toMinor } from '@/lib/format'
import { useCan, useLang, useMe, useMoney, useMore, usePick, useSend, useT, useWorld } from '@/lib/store'
import { moneySource } from '@/office/money-source'
import { DayBars, Page, Ranked, Stat } from '@/office/parts'
import type { Range, Reported } from '@/office/report'
import { useReport } from '@/office/use-report'
import { WrongAmounts } from '@/office/WrongAmounts'
import { fromServer } from '@/lib/server'
import { methodName } from '@/orders/order'
import { Cashes, CloseForDialog, Difference, useSeesExpected } from '@/orders/Pay'
import { Button, Card, Chip, Dialog, Empty, Field, Icon, Money, ReasonDialog, Search, Segmented, Skeleton } from '@/ui'

type Tab = 'payments' | 'refunds' | 'drawers' | 'reports'
export default function MoneyPage() { return <Connected make={moneySource}><Books /></Connected> }
function Books() {
  const t = useT(), w = useWorld(), can = useCan(), asked = new URLSearchParams(location.search).get('tab') as Tab | null, [tab, setTab] = useState<Tab>(asked ?? 'payments'), waiting = w.refunds.filter((r) => r.status === 'REQUESTED').length
  return (
    <Page>
      <Segmented<Tab> label={t('Money', 'المال')} value={tab} onChange={(v) => { setTab(v); history.replaceState(null, '', '?tab=' + v) }} options={[{ value: 'payments', label: t('Payments', 'المدفوعات') }, { value: 'refunds', label: t('Refunds', 'الاستردادات'), count: waiting }, { value: 'drawers', label: t('Drawers', 'الأدراج') }, ...(can('reports.read') ? [{ value: 'reports' as const, label: t('Reports', 'التقارير') }] : [])]} />
      {tab === 'payments' && <>{fromServer && can('payments.read') && <WrongAmounts />}<Payments /></>}{tab === 'refunds' && <Refunds />}{tab === 'drawers' && <Drawers />}{tab === 'reports' && can('reports.read') && <Reports />}
    </Page>
  )
}

/** The next part of a long list, first from this screen and then from the server. */
function Older({ all, n, setN, step }: { all: number; n: number; setN: (n: number) => void; step: number }) {
  const t = useT(), more = useMore(), [busy, setBusy] = useState(false)
  return (all > n || more) && <Button disabled={busy} onClick={async () => { if (all <= n + step && more) { setBusy(true); await more(); setBusy(false) } setN(n + step) }}>{t('Show older', 'الأقدم')}</Button>
}
function Payments() {
  const t = useT(), say = usePick(), w = useWorld(), can = useCan(), [lang] = useLang(), [q, setQ] = useState(''), [how, setHow] = useState(''), [n, setN] = useState(30), [back, setBack] = useState<Payment | null>(null)
  const list = w.payments.filter((p) => matches(q, ...payName(p.label), p.by) && (!how || p.method === how)), methods = [...new Set(w.payments.map((p) => p.method))]
  const left = (p: Payment) => p.leftMinor ?? p.amountMinor + p.tipMinor - p.refundedMinor - w.refunds.filter((r) => r.paymentId === p.id && r.status === 'REQUESTED').reduce((a, r) => a + r.amountMinor, 0)
  return (
    <>
      <div className="filters"><Search value={q} onChange={setQ} label={t('Order, table or person', 'طلب أو طاولة أو شخص')} /><div className="input"><select aria-label={t('Paid with', 'طريقة الدفع')} value={how} onChange={(e) => setHow(e.target.value)}><option value="">{t('Every way to pay', 'كل طرق الدفع')}</option>{methods.map((m) => <option key={m} value={m}>{say(methodName[m])}</option>)}</select></div></div>
      <Card>{list.length ? <div className="table-wrap"><table><thead><tr><th>{t('When', 'متى')}</th><th>{t('For', 'مقابل')}</th><th>{t('Paid with', 'طريقة الدفع')}</th><th>{t('Taken by', 'استلمها')}</th><th className="end">{t('Amount', 'المبلغ')}</th><th /></tr></thead>
        <tbody>{list.slice(0, n).map((p) => <tr key={p.id}><td className="num nowrap">{dayClock(p.at, lang)}</td><td className="label">{say(payName(p.label))}</td><td>{say(methodName[p.method])}{p.status === 'PENDING' && <> <Chip tone="warn">{t('Not paid yet', 'لم تُدفع بعد')}</Chip></>}{p.status === 'FAILED' && <> <Chip tone="bad">{t('Not paid', 'لم تُدفع')}</Chip></>}{p.tendered && <><br /><small className="muted">{t('gave', 'دفع')} <Cashes cash={p.tendered} /></small></>}</td><td>{p.by || '–'}</td><td className="end"><Money minor={p.amountMinor + p.tipMinor} className="label" />{p.refundedMinor > 0 && <><br /><small className="danger">{t('refunded', 'مسترد')} <Money minor={p.refundedMinor} /></small></>}</td><td className="end">{can('refunds.request') && left(p) > 0 && <Button small onClick={() => setBack(p)}>{t('Refund', 'استرداد')}</Button>}</td></tr>)}</tbody></table></div> : <Empty icon="money" title={w.payments.length ? t('No payment fits this search.', 'لا دفعة تطابق البحث.') : t('No payments yet.', 'لا مدفوعات بعد.')} />}
        <Older all={list.length} n={n} setN={setN} step={30} /></Card>
      {back && <AskRefund p={back} max={left(back)} onClose={() => setBack(null)} />}
    </>
  )
}
const reasons: Text[] = [['Arrived cold', 'وصل باردًا'], ['Something was missing', 'نقص شيء من الطلب'], ['Wrong dish', 'طبق خاطئ'], ['Charged twice', 'دُفع مرتين']]
function AskRefund({ p, max, onClose }: { p: Payment; max: number; onClose: () => void }) {
  const t = useT(), say = usePick(), act = useSend(), money = useMoney(), [busy, setBusy] = useState(false), [amount, setAmount] = useState((max / 100).toFixed(2)), [reason, setReason] = useState(''), m = toMinor(amount), bad = !m || m > max
  return (
    <Dialog title={t(`Refund ${p.label}`, `استرداد ${payName(p.label)[1]}`)} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="danger" disabled={busy || bad || reason.trim().length < 3} onClick={async () => { if (bad) return; setBusy(true); const ok = await act({ type: 'refund.ask', paymentId: p.id, amountMinor: m, reason: reason.trim() }, ['Asked. A second person decides.', 'أُرسل الطلب. شخص ثانٍ يقرر.']); setBusy(false); if (ok) onClose() }}>{bad ? t('Ask for the refund', 'اطلب الاسترداد') : t(`Ask to refund ${money(m)}`, `اطلب استرداد ${money(m)}`)}</Button></>}>
      <p className="note"><Icon name="people" />{t('Nothing is paid back yet. Someone else has to approve it.', 'لن يُعاد شيء الآن. يجب أن يوافق شخص آخر.')}</p>
      <Field label={t('Amount', 'المبلغ')} suffix="$" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} error={bad ? t(`Up to ${money(max)}`, `حتى ${money(max)}`) : null} />
      <div className="wrap">{reasons.map((r) => <button key={r[0]} type="button" className={`pill${reason === say(r) ? ' is-on' : ''}`} onClick={() => setReason(say(r))}>{say(r)}</button>)}</div>
      <Field label={t('Reason', 'السبب')} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Dialog>
  )
}
function Refunds() {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), can = useCan(), me = useMe(), money = useMoney(), [lang] = useLang(), [busy, setBusy] = useState(false), [n, setN] = useState(30), [ref, setRef] = useState(''), [sure, setSure] = useState<{ id: string; what: 'yes' | 'no' | 'sent' } | null>(null)
  const name = (id?: string) => w.staff.find((s) => s.id === id)?.name ?? '', about = (x: Refund) => say(payName(x.label ?? w.payments.find((p) => p.id === x.paymentId)?.label ?? '')), r = w.refunds.find((x) => x.id === sure?.id)
  const send = async (a: Parameters<typeof act>[0], done: Text) => { setBusy(true); const ok = await act(a, done); setBusy(false); if (ok) setSure(null) }
  if (!w.refunds.length) return <Empty icon="money" title={t('No refunds. Good.', 'لا استردادات. ممتاز.')} />
  return (
    <><div className="cards">{w.refunds.slice(0, n).map((x) => { const own = x.requestedBy === me?.id; return (
      <Card key={x.id} title={<Money minor={x.amountMinor} />} end={<Chip tone={x.status === 'REQUESTED' ? 'warn' : x.status === 'SUCCEEDED' ? 'good' : x.status === 'PROCESSING' ? 'warn' : 'bad'}>{x.status === 'REQUESTED' ? t('Waiting', 'بالانتظار') : x.status === 'SUCCEEDED' ? t('Paid back', 'أُعيد المبلغ') : x.status === 'PROCESSING' ? (x.byHand ? t('Send it back', 'أعد المبلغ') : t('On its way', 'في الطريق')) : x.status === 'FAILED' ? t('Did not work', 'لم ينجح') : t('Refused', 'مرفوض')}</Chip>}>
        <div><p className="label">{about(x)}</p><p><bdi>“{x.reason}”</bdi></p><p className="small muted">{x.requestedBy ? t(`Asked by ${name(x.requestedBy)}`, `بطلب من ${name(x.requestedBy)}`) : t('Started by the system', 'بدأه النظام')} · {dayClock(x.at, lang)}</p>{x.decidedBy && <p className="small muted">{t(`Decided by ${name(x.decidedBy)}`, `القرار من ${name(x.decidedBy)}`)}</p>}</div>
        {x.status === 'REQUESTED' && (own ? <p className="note"><Icon name="people" />{t('You asked for this one, so someone else decides.', 'أنت من طلبه، لذلك يقرر شخص آخر.')}</p> : can('refunds.approve') ? <div className="row"><Button tone="dark" className="grow" onClick={() => setSure({ id: x.id, what: 'yes' })}>{t('Approve', 'وافق')}</Button><Button className="grow" onClick={() => setSure({ id: x.id, what: 'no' })}>{t('Refuse', 'ارفض')}</Button></div> : <p className="muted">{t('A manager decides.', 'المدير يقرر.')}</p>)}
        {x.byHand && (can('refunds.approve') ? <><p className="note note-warn"><Icon name="alert" />{t('This money does not go back by itself. Send it, then write the transfer number here.', 'هذا المبلغ لا يعود تلقائيًا. أرسله ثم اكتب رقم التحويل هنا.')}</p><Button tone="dark" onClick={() => { setRef(''); setSure({ id: x.id, what: 'sent' }) }}>{t('I sent it back', 'أعدتُ المبلغ')}</Button></> : <p className="muted">{t('A manager sends it back.', 'المدير يعيد المبلغ.')}</p>)}
      </Card>) })}
    </div>
      <Older all={w.refunds.length} n={n} setN={setN} step={30} />
      {r && sure?.what === 'yes' && <Dialog title={t(`Pay back ${money(r.amountMinor)}?`, `إعادة ${money(r.amountMinor)}؟`)} onClose={() => setSure(null)} footer={<><Button onClick={() => setSure(null)}>{t('Not yet', 'ليس بعد')}</Button><Button tone="primary" disabled={busy} onClick={() => void send({ type: 'refund.decide', id: r.id, ok: true }, ['Refund approved.', 'تمت الموافقة على الاسترداد.'])}>{t(`Pay back ${money(r.amountMinor)}`, `أعد ${money(r.amountMinor)}`)}</Button></>}><p>{about(r)}: <bdi>“{r.reason}”</bdi>. {t('This cannot be undone.', 'لا يمكن التراجع عن ذلك.')}</p></Dialog>}
      {r && sure?.what === 'no' && <ReasonDialog title={t('Refuse this refund?', 'رفض هذا الاسترداد؟')} effect={t(`${about(r)}: “${r.reason}”. ${name(r.requestedBy)} can ask again.`, `${about(r)}: “${r.reason}”. يمكن لـ${name(r.requestedBy)} الطلب مجددًا.`)} action={t('Refuse it', 'ارفضه')} reasons={[['The order was right', 'الطلب كان صحيحًا'], ['Already paid back', 'أُعيد المبلغ سابقًا'], ['Wrong amount', 'المبلغ خاطئ']]} onClose={() => setSure(null)} onConfirm={(reason) => act({ type: 'refund.decide', id: r.id, ok: false, reason }, ['Refund refused.', 'رُفض الاسترداد.'])} />}
      {r && sure?.what === 'sent' && <Dialog title={t(`${money(r.amountMinor)} sent back?`, `هل أُعيد ${money(r.amountMinor)}؟`)} onClose={() => setSure(null)} footer={<><Button onClick={() => setSure(null)}>{t('Not yet', 'ليس بعد')}</Button><Button tone="primary" disabled={busy || !ref.trim()} onClick={() => void send({ type: 'refund.done', id: r.id, reference: ref.trim() }, ['Saved as paid back.', 'سُجّل أن المبلغ أُعيد.'])}>{t('Save', 'احفظ')}</Button></>}><p>{about(r)}</p><Field label={t('Transfer number', 'رقم التحويل')} dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} hint={t('For cash, write who gave it.', 'للنقد، اكتب من سلّمه.')} /></Dialog>}
    </>
  )
}
function Drawers() {
  const t = useT(), w = useWorld(), [lang] = useLang(), [n, setN] = useState(30), sees = useSeesExpected(), me = useMe(), can = useCan(), [shut, setShut] = useState(''), open = w.drawers.find((d) => d.id === shut), nameOf = (id: string) => w.staff.find((s) => s.id === id)?.name ?? ''
  if (!w.drawers.length) return <Empty icon="till" title={t('No drawer has been opened yet.', 'لم يُفتح أي درج بعد.')} />
  return <><div className="cards">{w.drawers.slice(0, n).map((d) => <Card key={d.id} title={nameOf(d.staffId)} end={d.closedAt ? <Chip>{t('Closed', 'مغلق')}</Chip> : <Chip tone="good">{t('Open', 'مفتوح')}</Chip>}>
    <p className="small muted">{dayClock(d.openedAt, lang)}{d.closedAt ? ` – ${dayClock(d.closedAt, lang)}` : ''}</p>
    <div className="row between"><span>{t('Started with', 'بدأ بـ')}</span><span><Cashes cash={d.float} /></span></div>{d.expected !== null && (sees || d.closedAt) && <div className="row between label"><span>{d.closedAt ? t('Expected', 'المتوقع') : t('Should be inside', 'يجب أن يحتوي')}</span><span><Cashes cash={drawerExpected(d)} /></span></div>}
    {d.counted && <><div className="row between"><span>{t('Counted', 'المعدود')}</span><span><Cashes cash={d.counted} /></span></div><Difference has={drawerExpected(d)} counted={d.counted} /></>}
    {!d.closedAt && d.staffId !== me?.id && can('refunds.approve') && <Button wide onClick={() => setShut(d.id)}>{t('Count and close it', 'عدّه وأغلقه')}</Button>}
  </Card>)}</div>{open && <CloseForDialog drawer={open} name={nameOf(open.staffId)} onClose={() => setShut('')} />}<Older all={w.drawers.length} n={n} setN={setN} step={30} /></>
}
function Reports() {
  const t = useT(), say = usePick(), [days, setDays] = useState<Range>(7), { r, failed, again } = useReport(days)
  return (
    <>
      <Segmented<Range> label={t('Period', 'الفترة')} value={days} onChange={setDays} options={[{ value: 1, label: t('Today', 'اليوم') }, { value: 7, label: t('Last 7 days', 'آخر 7 أيام') }]} />
      {r ? <Figures r={r} days={days} /> : failed ? <Empty icon="alert" title={t('No answer from the server.', 'لا جواب من الخادم.')}><Button tone="dark" onClick={again}>{t('Try again', 'حاول مجددًا')}</Button></Empty> : <Skeleton rows={6} />}
    </>
  )
}
function Figures({ r, days }: { r: Reported; days: Range }) {
  const t = useT(), say = usePick()
  return (
    <>
      <div className="stats"><Stat label={t('Sales', 'المبيعات')} value={<Money minor={r.sales} />} note={t('after refunds', 'بعد الاستردادات')} /><Stat label={t('Orders', 'الطلبات')} value={r.orders} /><Stat label={t('Tips', 'الإكراميات')} value={<Money minor={r.tips} />} /><Stat label={t('Refunded', 'المسترد')} value={<Money minor={r.refunds} />} /></div>
      <div className="split"><Card title={days === 7 ? t('Sales per day', 'المبيعات اليومية') : t('Today beside the last days', 'اليوم مقارنة بالأيام السابقة')}><DayBars days={r.byDay} label={t('Sales per day', 'المبيعات اليومية')} /></Card>
        <Card title={t('How people paid', 'طرق الدفع')}>{r.methods.length ? <Ranked rows={r.methods.map(([m, v]) => ({ key: m, name: say(methodName[m]), size: v, value: <Money minor={v} /> }))} /> : <Empty icon="money" title={t('Nothing yet.', 'لا شيء بعد.')} />}</Card></div>
      <Card title={t('Dishes sold', 'الأطباق المباعة')}>{r.dishes.length ? <div className="table-wrap"><table><thead><tr><th>{t('Dish', 'الطبق')}</th><th className="end">{t('Sold', 'العدد')}</th><th className="end">{t('Before discounts', 'قبل الخصم')}</th></tr></thead><tbody>{r.dishes.map((d) => <tr key={d.name[0]}><td className="label">{say(d.name)}</td><td className="end num">{d.n}</td><td className="end"><Money minor={d.minor} /></td></tr>)}</tbody></table></div> : <Empty icon="slice" title={t('Nothing sold in this time.', 'لم يُبع شيء في هذه الفترة.')} />}</Card>
    </>
  )
}
