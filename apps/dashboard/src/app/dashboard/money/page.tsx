'use client'
import { useState } from 'react'
import { drawerExpected, matches, type Payment, type Text } from '@/lib/api'
import { dayClock, payName, toMinor } from '@/lib/format'
import { useAct, useCan, useLang, useMe, useMoney, useNow, usePick, useT, useWorld } from '@/lib/store'
import { DayBars, Page, Ranked, Stat } from '@/office/parts'
import { report, type Range } from '@/office/report'
import { methodName } from '@/orders/order'
import { Cashes, Difference, useSeesExpected } from '@/orders/Pay'
import { Button, Card, Chip, Dialog, Empty, Field, Icon, Money, Search, Segmented } from '@/ui'

type Tab = 'payments' | 'refunds' | 'drawers' | 'reports'
export default function MoneyPage() {
  const t = useT(), w = useWorld(), can = useCan(), asked = new URLSearchParams(location.search).get('tab') as Tab | null, [tab, setTab] = useState<Tab>(asked ?? 'payments'), waiting = w.refunds.filter((r) => r.status === 'REQUESTED').length
  return (
    <Page>
      <Segmented<Tab> label={t('Money', 'المال')} value={tab} onChange={(v) => { setTab(v); history.replaceState(null, '', '?tab=' + v) }} options={[{ value: 'payments', label: t('Payments', 'المدفوعات') }, { value: 'refunds', label: t('Refunds', 'الاستردادات'), count: waiting }, { value: 'drawers', label: t('Drawers', 'الأدراج') }, ...(can('reports.read') ? [{ value: 'reports' as const, label: t('Reports', 'التقارير') }] : [])]} />
      {tab === 'payments' && <Payments />}{tab === 'refunds' && <Refunds />}{tab === 'drawers' && <Drawers />}{tab === 'reports' && can('reports.read') && <Reports />}
    </Page>
  )
}

function Payments() {
  const t = useT(), say = usePick(), w = useWorld(), can = useCan(), [lang] = useLang(), [q, setQ] = useState(''), [how, setHow] = useState(''), [n, setN] = useState(30), [back, setBack] = useState<Payment | null>(null)
  const list = w.payments.filter((p) => matches(q, ...payName(p.label), p.by) && (!how || p.method === how)), methods = [...new Set(w.payments.map((p) => p.method))]
  const left = (p: Payment) => p.amountMinor + p.tipMinor - p.refundedMinor - w.refunds.filter((r) => r.paymentId === p.id && r.status === 'REQUESTED').reduce((a, r) => a + r.amountMinor, 0)
  return (
    <>
      <div className="filters"><Search value={q} onChange={setQ} label={t('Order, table or person', 'طلب أو طاولة أو شخص')} /><div className="input"><select aria-label={t('Paid with', 'طريقة الدفع')} value={how} onChange={(e) => setHow(e.target.value)}><option value="">{t('Every way to pay', 'كل طرق الدفع')}</option>{methods.map((m) => <option key={m} value={m}>{say(methodName[m])}</option>)}</select></div></div>
      <Card>{list.length ? <div className="table-wrap"><table><thead><tr><th>{t('When', 'متى')}</th><th>{t('For', 'مقابل')}</th><th>{t('Paid with', 'طريقة الدفع')}</th><th>{t('Taken by', 'استلمها')}</th><th className="end">{t('Amount', 'المبلغ')}</th><th /></tr></thead>
        <tbody>{list.slice(0, n).map((p) => <tr key={p.id}><td className="num nowrap">{dayClock(p.at, lang)}</td><td className="label">{say(payName(p.label))}</td><td>{say(methodName[p.method])}{p.tendered && <><br /><small className="muted">{t('gave', 'دفع')} <Cashes cash={p.tendered} /></small></>}</td><td>{p.by}</td><td className="end"><Money minor={p.amountMinor + p.tipMinor} className="label" />{p.refundedMinor > 0 && <><br /><small className="danger">{t('refunded', 'مسترد')} <Money minor={p.refundedMinor} /></small></>}</td><td className="end">{can('refunds.request') && left(p) > 0 && <Button small onClick={() => setBack(p)}>{t('Refund', 'استرداد')}</Button>}</td></tr>)}</tbody></table></div> : <Empty icon="money" title={w.payments.length ? t('No payment fits this search.', 'لا دفعة تطابق البحث.') : t('No payments yet.', 'لا مدفوعات بعد.')} />}
        {list.length > n && <Button onClick={() => setN(n + 30)}>{t('Show older', 'الأقدم')}</Button>}</Card>
      {back && <AskRefund p={back} max={left(back)} onClose={() => setBack(null)} />}
    </>
  )
}
const reasons: Text[] = [['Arrived cold', 'وصل باردًا'], ['Something was missing', 'نقص شيء من الطلب'], ['Wrong dish', 'طبق خاطئ'], ['Charged twice', 'دُفع مرتين']]
function AskRefund({ p, max, onClose }: { p: Payment; max: number; onClose: () => void }) {
  const t = useT(), say = usePick(), act = useAct(), money = useMoney(), [amount, setAmount] = useState((max / 100).toFixed(2)), [reason, setReason] = useState(''), m = toMinor(amount), bad = !m || m > max
  return (
    <Dialog title={t(`Refund ${p.label}`, `استرداد ${payName(p.label)[1]}`)} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="danger" disabled={bad || reason.trim().length < 3} onClick={() => { if (!bad && act({ type: 'refund.ask', paymentId: p.id, amountMinor: m, reason: reason.trim() }, ['Asked. A second person decides.', 'أُرسل الطلب. شخص ثانٍ يقرر.'])) onClose() }}>{bad ? t('Ask for the refund', 'اطلب الاسترداد') : t(`Ask to refund ${money(m)}`, `اطلب استرداد ${money(m)}`)}</Button></>}>
      <p className="note"><Icon name="people" />{t('Nothing is paid back yet. Someone else has to approve it.', 'لن يُعاد شيء الآن. يجب أن يوافق شخص آخر.')}</p>
      <Field label={t('Amount', 'المبلغ')} suffix="$" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} error={bad ? t(`Up to ${money(max)}`, `حتى ${money(max)}`) : null} />
      <div className="wrap">{reasons.map((r) => <button key={r[0]} type="button" className={`pill${reason === say(r) ? ' is-on' : ''}`} onClick={() => setReason(say(r))}>{say(r)}</button>)}</div>
      <Field label={t('Reason', 'السبب')} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Dialog>
  )
}
function Refunds() {
  const t = useT(), say = usePick(), w = useWorld(), act = useAct(), can = useCan(), me = useMe(), money = useMoney(), [lang] = useLang(), [sure, setSure] = useState<{ id: string; ok: boolean } | null>(null)
  const name = (id?: string) => w.staff.find((s) => s.id === id)?.name ?? '', of = (id: string) => w.payments.find((p) => p.id === id), r = w.refunds.find((x) => x.id === sure?.id)
  if (!w.refunds.length) return <Empty icon="money" title={t('No refunds. Good.', 'لا استردادات. ممتاز.')} />
  return (
    <div className="cards">{w.refunds.map((x) => { const own = x.requestedBy === me?.id; return (
      <Card key={x.id} title={<Money minor={x.amountMinor} />} end={<Chip tone={x.status === 'REQUESTED' ? 'warn' : x.status === 'SUCCEEDED' ? 'good' : 'bad'}>{x.status === 'REQUESTED' ? t('Waiting', 'بالانتظار') : x.status === 'SUCCEEDED' ? t('Paid back', 'أُعيد المبلغ') : t('Refused', 'مرفوض')}</Chip>}>
        <div><p className="label">{say(payName(of(x.paymentId)?.label ?? ''))}</p><p><bdi>“{x.reason}”</bdi></p><p className="small muted">{t(`Asked by ${name(x.requestedBy)}`, `بطلب من ${name(x.requestedBy)}`)} · {dayClock(x.at, lang)}</p>{x.decidedBy && <p className="small muted">{t(`Decided by ${name(x.decidedBy)}`, `القرار من ${name(x.decidedBy)}`)}</p>}</div>
        {x.status === 'REQUESTED' && (own ? <p className="note"><Icon name="people" />{t('You asked for this one, so someone else decides.', 'أنت من طلبه، لذلك يقرر شخص آخر.')}</p> : can('refunds.approve') ? <div className="row"><Button tone="dark" className="grow" onClick={() => setSure({ id: x.id, ok: true })}>{t('Approve', 'وافق')}</Button><Button className="grow" onClick={() => setSure({ id: x.id, ok: false })}>{t('Refuse', 'ارفض')}</Button></div> : <p className="muted">{t('A manager decides.', 'المدير يقرر.')}</p>)}
      </Card>) })}
      {sure && r && <Dialog title={sure.ok ? t(`Pay back ${money(r.amountMinor)}?`, `إعادة ${money(r.amountMinor)}؟`) : t('Refuse this refund?', 'رفض هذا الاسترداد؟')} onClose={() => setSure(null)} footer={<><Button onClick={() => setSure(null)}>{t('Not yet', 'ليس بعد')}</Button><Button tone={sure.ok ? 'primary' : 'danger'} onClick={() => { if (act({ type: 'refund.decide', id: r.id, ok: sure.ok }, sure.ok ? ['Refund approved.', 'تمت الموافقة على الاسترداد.'] : ['Refund refused.', 'رُفض الاسترداد.'])) setSure(null) }}>{sure.ok ? t(`Pay back ${money(r.amountMinor)}`, `أعد ${money(r.amountMinor)}`) : t('Refuse it', 'ارفضه')}</Button></>}><p>{say(payName(of(r.paymentId)?.label ?? ''))}: <bdi>“{r.reason}”</bdi>. {sure.ok ? t('This cannot be undone.', 'لا يمكن التراجع عن ذلك.') : t(`${name(r.requestedBy)} can ask again.`, `يمكن لـ${name(r.requestedBy)} الطلب مجددًا.`)}</p></Dialog>}
    </div>
  )
}
function Drawers() {
  const t = useT(), w = useWorld(), [lang] = useLang(), sees = useSeesExpected()
  if (!w.drawers.length) return <Empty icon="till" title={t('No drawer has been opened yet.', 'لم يُفتح أي درج بعد.')} />
  return <div className="cards">{w.drawers.map((d) => <Card key={d.id} title={w.staff.find((s) => s.id === d.staffId)?.name} end={d.closedAt ? <Chip>{t('Closed', 'مغلق')}</Chip> : <Chip tone="good">{t('Open', 'مفتوح')}</Chip>}>
    <p className="small muted">{dayClock(d.openedAt, lang)}{d.closedAt ? ` – ${dayClock(d.closedAt, lang)}` : ''}</p>
    <div className="row between"><span>{t('Started with', 'بدأ بـ')}</span><span><Cashes cash={d.float} /></span></div>{(sees || d.closedAt) && <div className="row between label"><span>{d.closedAt ? t('Expected', 'المتوقع') : t('Should be inside', 'يجب أن يحتوي')}</span><span><Cashes cash={drawerExpected(d)} /></span></div>}
    {d.counted && <><div className="row between"><span>{t('Counted', 'المعدود')}</span><span><Cashes cash={d.counted} /></span></div><Difference has={drawerExpected(d)} counted={d.counted} /></>}
  </Card>)}</div>
}
function Reports() {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow(), [days, setDays] = useState<Range>(7), r = report(w, now, days)
  return (
    <>
      <Segmented<Range> label={t('Period', 'الفترة')} value={days} onChange={setDays} options={[{ value: 1, label: t('Today', 'اليوم') }, { value: 7, label: t('Last 7 days', 'آخر 7 أيام') }]} />
      <div className="stats"><Stat label={t('Sales', 'المبيعات')} value={<Money minor={r.sales} />} note={t('after refunds', 'بعد الاستردادات')} /><Stat label={t('Orders', 'الطلبات')} value={r.orders} /><Stat label={t('Tips', 'الإكراميات')} value={<Money minor={r.tips} />} /><Stat label={t('Refunded', 'المسترد')} value={<Money minor={r.refunds} />} /></div>
      <div className="split"><Card title={days === 7 ? t('Sales per day', 'المبيعات اليومية') : t('Today beside the last days', 'اليوم مقارنة بالأيام السابقة')}><DayBars days={r.byDay} label={t('Sales per day', 'المبيعات اليومية')} /></Card>
        <Card title={t('How people paid', 'طرق الدفع')}>{r.methods.length ? <Ranked rows={r.methods.map(([m, v]) => ({ key: m, name: say(methodName[m]), size: v, value: <Money minor={v} /> }))} /> : <Empty icon="money" title={t('Nothing yet.', 'لا شيء بعد.')} />}</Card></div>
      <Card title={t('Dishes sold', 'الأطباق المباعة')}>{r.dishes.length ? <div className="table-wrap"><table><thead><tr><th>{t('Dish', 'الطبق')}</th><th className="end">{t('Sold', 'العدد')}</th><th className="end">{t('Before discounts', 'قبل الخصم')}</th></tr></thead><tbody>{r.dishes.map((d) => <tr key={d.name[0]}><td className="label">{say(d.name)}</td><td className="end num">{d.n}</td><td className="end"><Money minor={d.minor} /></td></tr>)}</tbody></table></div> : <Empty icon="slice" title={t('Nothing sold in this time.', 'لم يُبع شيء في هذه الفترة.')} />}</Card>
    </>
  )
}
