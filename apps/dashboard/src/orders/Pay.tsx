'use client'
import QRCode from 'qrcode'
import { paper } from '@/lib/theme-page'
import { useEffect, useState } from 'react'
import { billOf, branchName, drawerExpected, formatMoney, lbpToUsd, toLbp, type Cash, type Drawer, type Order, type Payment, type Session } from '@/lib/api'
import { dayClock, toMinor } from '@/lib/format'
import { fromServer } from '@/lib/server'
import { useBusy, useCan, useLang, useMe, useMoney, useNow, usePick, useSend, useT, useWorld } from '@/lib/store'
import { Button, cx, Dialog, Field, Icon, Money, ReasonDialog, Segmented } from '@/ui'
import { lineTitle, live, methodName } from './order'

export type Due = { title: string; minor: number; orderId?: string; sessionId?: string; shareId?: string; /** The staff made this part for the payment, so it goes when nobody pays. */ mine?: boolean }
/** What should be in a drawer. Whoever counts it does not see that before (threat model, T-33); it is for those who may read the list of changes, where it is written too. */
export const useSeesExpected = () => useCan()('audit.read')
export const useMyDrawer = () => { const w = useWorld(), me = useMe(); return w.drawers.find((d) => d.staffId === me?.id && !d.closedAt) }

/** Same rule as the shared reducer, shown before anything is taken: dollars as whole notes, the rest in pounds. */
export function changeFor(dueMinor: number, given: Cash, rate: number, changeIn: 'USD' | 'LBP') {
  const over = given.USD + lbpToUsd(given.LBP, rate) - dueMinor
  const usd = changeIn === 'USD' ? Math.floor(Math.max(0, over) / 100) * 100 : 0
  return { missing: over + Math.ceil(50_000 / rate) < 0 ? -over : 0, change: { USD: usd, LBP: toLbp(Math.max(0, over) - usd, rate) } satisfies Cash }
}
const usdNotes = [100, 500, 1000, 2000, 5000, 10000], lbpNotes = [50_000, 100_000, 500_000, 1_000_000]

export function PayDialog({ due: asked, onClose, onPaid }: { due: Due; onClose: () => void; onPaid?: () => void }) {
  const t = useT(), w = useWorld(), drawer = useMyDrawer(), send = useSend(), [busy, run] = useBusy(), money = useMoney(), rate = w.settings.rate
  // Opens on what the guest chose on their own phone.
  const share = asked.shareId ? w.sessions[asked.sessionId ?? '']?.shares.find((x) => x.id === asked.shareId) : undefined
  // The bill says what a part costs, not the button that opened this.
  const order = asked.orderId ? w.orders.find((o) => o.id === asked.orderId) : undefined
  const due = share ? { ...asked, minor: share.amountMinor + share.tipMinor } : order ? { ...asked, title: t(`Order ${order.number}`, `الطلب ${order.number}`), minor: order.quote.totalMinor } : asked
  const chosen = due.shareId ? share?.method : order?.payment.method
  const [how, setHow] = useState<'cash' | 'qr'>(chosen === 'WHISH_QR' && w.settings.whishQr ? 'qr' : 'cash'), [usd, setUsd] = useState(''), [lbp, setLbp] = useState(''), [field, setField] = useState<'USD' | 'LBP'>('USD'), [changeIn, setChangeIn] = useState<'USD' | 'LBP'>('USD')
  const [paid, setPaid] = useState<{ change?: Cash } | null>(null)
  const given: Cash = { USD: toMinor(usd) ?? 0, LBP: toMinor(lbp, 0) ?? 0 }, any = given.USD + given.LBP > 0
  const { missing, change } = changeFor(due.minor, given, rate, changeIn)
  const target = { ...(due.orderId ? { orderId: due.orderId } : {}), ...(due.sessionId ? { sessionId: due.sessionId } : {}), ...(due.shareId ? { shareId: due.shareId } : {}) }
  const press = (k: string) => { const set = field === 'USD' ? setUsd : setLbp; set((v) => (k === 'back' ? v.slice(0, -1) : k === '.' ? (field === 'LBP' || v.includes('.') ? v : (v || '0') + '.') : /\.\d\d$/.test(v) || v.length > 9 ? v : v + k)) }
  const note = (n: number) => (field === 'USD' ? setUsd(String((given.USD + n) / 100)) : setLbp(String(given.LBP + n)))
  if (paid) return <PaidDialog due={due} {...(paid.change ? { change: paid.change } : {})} onClose={() => { onPaid?.(); onClose() }} />
  return (
    <Dialog wide title={due.title} sub={<span className="due"><Money minor={due.minor} /><Money minor={toLbp(due.minor, rate)} currency={w.settings.secondCurrency} /></span>} onClose={onClose}
      footer={how === 'cash' ? (drawer ? <Button tone="primary" disabled={!any || missing > 0 || busy} onClick={() => run(async () => { if (await send({ type: 'cash.take', ...target, tendered: given, changeIn })) setPaid({ change }) })}>{!any ? t('Type what they give you', 'أدخل المبلغ المستلم') : missing ? t(`${money(missing)} missing`, `ينقص ${money(missing)}`) : t('Take the cash', 'استلم النقد')}</Button> : undefined)
        : <Button tone="primary" icon="check" disabled={busy} onClick={() => run(async () => { if (await send({ type: 'qr.confirm', ...target })) setPaid({}) })}>{t(`I see ${money(due.minor)} on our Whish`, `أرى ${money(due.minor)} في حساب ويش`)}</Button>}>
      {w.settings.whishQr && (due.orderId || due.shareId) && <Segmented label={t('How they pay', 'طريقة الدفع')} value={how} onChange={setHow} options={[{ value: 'cash', label: t('Cash', 'نقدًا') }, { value: 'qr', label: t('Whish QR', 'رمز ويش') }]} />}
      {how === 'qr' ? <WhishQr /> : !drawer ? <DrawerOpen /> : (
        <div className="cash">
          <div className="stack-s">
            {(['USD', 'LBP'] as const).map((c) => <label key={c} className={cx('cash-field', field === c && 'is-on')}><span>{c === 'USD' ? t('Dollars', 'دولار') : t('Lebanese pounds', 'ليرة لبنانية')}</span><input inputMode="decimal" className="num" dir="ltr" value={c === 'USD' ? usd : lbp} placeholder="0" onFocus={() => setField(c)} onChange={(e) => (c === 'USD' ? setUsd : setLbp)(e.target.value.replace(c === 'USD' ? /[^\d.]/g : /\D/g, ''))} /></label>)}
            <div className="wrap">
              <button type="button" className="pill" onClick={() => { if (field === 'USD') { setUsd((due.minor / 100).toFixed(2)); setLbp('') } else { setLbp(String(toLbp(due.minor, rate))); setUsd('') } }}>{t('Exact', 'المبلغ تمامًا')}</button>
              {(field === 'USD' ? usdNotes : lbpNotes).map((n) => <button key={n} type="button" className="pill" onClick={() => note(n)}><span className="num" dir="ltr">+{field === 'USD' ? `$${n / 100}` : n.toLocaleString('en-US')}</span></button>)}
              {any && <button type="button" className="pill" onClick={() => { setUsd(''); setLbp('') }}>{t('Clear', 'مسح')}</button>}
            </div>
            <div className="change" aria-live="polite">
              <div className="row between"><span className="label">{t('Change to give back', 'الباقي للزبون')}</span><Segmented label={t('Change in', 'الباقي بعملة')} value={changeIn} onChange={setChangeIn} options={[{ value: 'USD', label: '$' }, { value: 'LBP', label: t('LBP', 'ل.ل') }]} /></div>
              <ChangeAmount cash={any && !missing ? change : { USD: 0, LBP: 0 }} />
              <p className="small muted">{t('Rate', 'سعر الصرف')}: <span className="num" dir="ltr">$1 = {rate.toLocaleString('en-US')}</span></p>
            </div>
          </div>
          <div className="keypad" dir="ltr">{['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'back'].map((k) => <button key={k} type="button" aria-label={k === 'back' ? t('Delete one digit', 'حذف رقم') : k} disabled={k === '.' && field === 'LBP'} onClick={() => press(k)}>{k === 'back' ? <Icon name="back" size="lg" /> : k}</button>)}</div>
        </div>
      )}
    </Dialog>
  )
}
export function ChangeAmount({ cash }: { cash: Cash }) {
  const w = useWorld()
  return <p className="change-sum">{(cash.USD > 0 || !cash.LBP) && <Money minor={cash.USD} />}{cash.USD > 0 && cash.LBP > 0 && ' + '}{cash.LBP > 0 && <Money minor={cash.LBP} currency={w.settings.secondCurrency} />}</p>
}
function WhishQr() {
  const t = useT(), { settings } = useWorld(), [src, setSrc] = useState('')
  // lint-ok: pixels of the picture, not its size on screen
  useEffect(() => { let on = true; void QRCode.toDataURL(settings.whishQrText, { margin: 1, width: 448 }).then((v) => { if (on) setSrc(v) }); return () => { on = false } }, [settings.whishQrText])
  return <div className="qr-pay">{src && <img src={src} alt={t('Whish QR code of the restaurant', 'رمز ويش الخاص بالمطعم')} />}<p>{t('The customer scans this in Whish. Check that the money arrived in the restaurant account before you confirm: this code cannot tell us by itself.', 'يمسح الزبون الرمز في تطبيق ويش. تأكد من وصول المبلغ إلى حساب المطعم قبل التأكيد، فالرمز لا يخبرنا تلقائيًا.')}</p></div>
}
function PaidDialog({ due, change, onClose }: { due: Due; change?: Cash; onClose: () => void }) {
  const t = useT(), w = useWorld()
  const order = w.orders.find((o) => o.id === due.orderId), session = due.sessionId ? w.sessions[due.sessionId] : undefined
  return (
    <Dialog title={t('Paid', 'تم الدفع')} onClose={onClose} footer={<><Button icon="print" onClick={() => print()}>{t('Print receipt', 'اطبع الإيصال')}</Button><Button tone="dark" onClick={onClose}>{t('Done', 'تم')}</Button></>}>
      {change && change.USD + change.LBP > 0 ? <div className="change"><span className="label">{t('Give back', 'أعد إلى الزبون')}</span><ChangeAmount cash={change} /></div> : <p className="label">{t('No change to give back.', 'لا باقي للإعادة.')}</p>}
      <Receipt {...(order ? { order } : {})} {...(session ? { session } : {})} />
    </Dialog>
  )
}

/** Printed at the end, when the guests want to pay or have paid (owner's decision 12 and 13). */
export function Receipt({ order, session }: { order?: Order; session?: Session }) {
  const t = useT(), say = usePick(), [lang] = useLang(), w = useWorld(), now = useNow()
  const orders = order ? [order] : w.orders.filter((o) => o.sessionId === session?.id && !['CANCELLED', 'REJECTED'].includes(o.status))
  const bill = session && billOf(w, session.id), q = bill?.totals ?? order?.quote
  if (!q) return null
  const pays: Payment[] = w.payments.filter((p) => (session ? p.sessionId === session.id : p.orderId === order?.id) && p.status === 'CAPTURED')
  const rows: [string, number][] = [[t('Subtotal', 'المجموع الفرعي'), q.subtotalMinor], [t('Discount', 'الخصم'), -q.discountMinor], [t('Delivery', 'التوصيل'), q.deliveryFeeMinor], [t('Service', 'الخدمة'), q.serviceChargeMinor], [t('Tax', 'الضريبة'), q.taxMinor], [t('Taken off', 'خصم من المطعم'), -(bill ? bill.adjustedMinor ?? 0 : order?.adjustedMinor ?? 0)], [t('Tip', 'إكرامية'), q.tipMinor]]
  const f = (m: number, c = q.currency) => formatMoney(m, c, lang)
  // The number it had that evening: the table may have moved or gone since.
  const number = session && (orders[0]?.tableNumber ?? w.tables.find((x) => x.id === session.tableId)?.number ?? ''), open = !!bill && bill.remainingMinor > 0
  return (
    <div className="receipt print" style={paper}>
      <img src="/brand/logo.png" alt="Habibizza" /><p><b>{say(branchName(w))}</b></p><p>{say([w.settings.addressEn || w.settings.addressAr, w.settings.addressAr || w.settings.addressEn])}</p><p>{dayClock(session?.closedAt ?? now, lang)}</p>
      {open && <p><b>{t('Bill, not paid yet', 'فاتورة غير مدفوعة بعد')}</b></p>}
      <p>{session ? t(`Table ${number}`, `طاولة ${number}`) : t(`Order ${order?.number ?? ''}`, `الطلب ${order?.number ?? ''}`)}</p><hr />
      {orders.flatMap(live).map((l) => <div key={l.id}><span>{l.qty} {say(lineTitle(l))}</span><span dir="ltr">{f(l.totalMinor)}</span></div>)}<hr />
      {rows.filter(([, m]) => m !== 0).map(([n, m]) => <div key={n}><span>{n}</span><span dir="ltr">{f(m)}</span></div>)}
      <div className="receipt-total"><span>{t('Total', 'المجموع')}</span><span dir="ltr">{f(q.totalMinor + (session ? q.tipMinor : 0))}</span></div>
      {q.taxIncludedMinor > 0 && <p>{t(`includes ${f(q.taxIncludedMinor)} tax`, `يشمل ${f(q.taxIncludedMinor)} ضريبة`)}</p>}<hr />
      {pays.map((p) => <div key={p.id}><span>{say(methodName[p.method])}{session && p.label.includes('·') ? ` (${p.label.split('·').pop()?.trim()})` : ''}</span><span dir="ltr">{f(p.amountMinor + p.tipMinor)}</span></div>)}
      {!!bill?.remainingMinor && <div className="receipt-total"><span>{t('Still to pay', 'المتبقي')}</span><span dir="ltr">{f(bill.remainingMinor)}</span></div>}
      <p>{t('Made with love, habibi.', 'صُنعت بحب، حبيبي.')}</p>{!fromServer && <p>{t('Demo receipt, not a real sale', 'إيصال تجريبي وليس بيعًا حقيقيًا')}</p>}
    </div>
  )
}

// ---- drawer ------
function CashFields({ value, onChange, labels }: { value: { usd: string; lbp: string }; onChange: (v: { usd: string; lbp: string }) => void; labels: [string, string] }) {
  return <div className="two"><Field label={labels[0]} suffix="$" inputMode="decimal" dir="ltr" value={value.usd} onChange={(e) => onChange({ ...value, usd: e.target.value })} error={value.usd && toMinor(value.usd) === null ? '0.00' : null} /><Field label={labels[1]} suffix="LBP" inputMode="numeric" dir="ltr" value={value.lbp} onChange={(e) => onChange({ ...value, lbp: e.target.value })} error={value.lbp && toMinor(value.lbp, 0) === null ? '0' : null} /></div>
}
const cashOf = (v: { usd: string; lbp: string }): Cash | null => { const USD = v.usd ? toMinor(v.usd) : 0, LBP = v.lbp ? toMinor(v.lbp, 0) : 0; return USD === null || LBP === null ? null : { USD, LBP } }

export function DrawerOpen() {
  const t = useT(), send = useSend(), [busy, run] = useBusy(), [v, setV] = useState({ usd: '', lbp: '' }), cash = cashOf(v)
  return (
    <div className="stack-s"><p className="note">{t('Your drawer is closed. Count what is inside and open it, then you can take cash.', 'درجك مغلق. عدّ ما بداخله وافتحه لتتمكن من استلام النقد.')}</p>
      <CashFields value={v} onChange={setV} labels={[t('Dollars inside', 'الدولار في الدرج'), t('Pounds inside', 'الليرة في الدرج')]} />
      <Button tone="dark" icon="till" disabled={!cash || busy} onClick={() => cash && run(() => send({ type: 'drawer.open', float: cash }, ['Drawer open.', 'فُتح الدرج.']))}>{t('Open my drawer', 'افتح درجي')}</Button></div>
  )
}
export function DrawerDialog({ drawer, onClose }: { drawer?: Drawer; onClose: () => void }) {
  const t = useT(), w = useWorld(), send = useSend(), [busy, run] = useBusy(), [lang] = useLang(), sees = useSeesExpected(), [done, setDone] = useState(''), over = w.drawers.find((d) => d.id === done), closed = over?.counted && { has: drawerExpected(over), counted: over.counted }
  const [tab, setTab] = useState<'now' | 'move' | 'close'>('now'), [kind, setKind] = useState<'IN' | 'OUT'>('OUT'), [v, setV] = useState({ usd: '', lbp: '' }), [note, setNote] = useState('')
  if (closed) return <Dialog title={t('Drawer closed', 'أُغلق الدرج')} onClose={onClose} footer={<Button tone="dark" onClick={onClose}>{t('Done', 'تم')}</Button>}><div className="stack-s"><div className="row between"><span>{t('Counted', 'المعدود')}</span><span className="label"><Cashes cash={closed.counted} /></span></div><div className="row between"><span>{t('Expected', 'المتوقع')}</span><span className="label"><Cashes cash={closed.has} /></span></div><Difference has={closed.has} counted={closed.counted} /></div></Dialog>
  if (!drawer) return <Dialog title={t('Drawer', 'درج النقود')} onClose={onClose}><DrawerOpen /></Dialog>
  const has = drawerExpected(drawer), cash = cashOf(v), counted = v.usd !== '' && v.lbp !== '' && cash
  const go = (x: typeof tab) => { setTab(x); setV({ usd: '', lbp: '' }); setNote('') }
  return (
    <Dialog title={t('Drawer', 'درج النقود')} sub={t(`Open since ${dayClock(drawer.openedAt, lang)}`, `مفتوح منذ ${dayClock(drawer.openedAt, lang)}`)} onClose={onClose}>
      <Segmented label={t('Drawer', 'درج النقود')} value={tab} onChange={go} options={[{ value: 'now', label: t('Now', 'الآن') }, { value: 'move', label: t('Cash in or out', 'إدخال أو إخراج') }, { value: 'close', label: t('Close', 'إغلاق') }]} />
      {tab === 'now' && <>{sees ? <div className="change"><span className="label">{t('Should be inside', 'يجب أن يحتوي')}</span><ChangeAmount cash={has} /></div> : <div className="row between"><span>{t('Started with', 'بدأ بـ')}</span><span className="label"><Cashes cash={drawer.float} /></span></div>}
        <ul>{drawer.moves.filter((m) => sees || m.kind !== 'SALE').reverse().slice(0, 30).map((m, i) => <li key={i} className="dish-row"><div className="grow"><p className="label">{m.note}</p><p className="small muted">{dayClock(m.at, lang)}</p></div><span dir="ltr" className={cx('num', m.kind === 'OUT' && 'danger')}>{m.kind === 'OUT' ? '−' : ''}<Cashes cash={m.cash} /></span></li>)}</ul></>}
      {tab === 'move' && <div className="stack-s"><Segmented label={t('Direction', 'الاتجاه')} value={kind} onChange={setKind} options={[{ value: 'OUT', label: t('Take out', 'إخراج') }, { value: 'IN', label: t('Put in', 'إدخال') }]} /><CashFields value={v} onChange={setV} labels={[t('Dollars', 'دولار'), t('Pounds', 'ليرة')]} /><Field label={t('What for', 'السبب')} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button tone="dark" disabled={!cash || cash.USD + cash.LBP === 0 || note.trim().length < 3 || busy} onClick={() => run(async () => { if (cash && await send({ type: 'drawer.move', kind, cash, note: note.trim() }, ['Written down.', 'تم التسجيل.'])) go('now') })}>{kind === 'OUT' ? t('Take this out', 'إخراج المبلغ') : t('Put this in', 'إدخال المبلغ')}</Button></div>}
      {tab === 'close' && <div className="stack-s"><p>{t('Count everything in the drawer, then type both amounts. You see afterwards whether it matches.', 'عدّ كل ما في الدرج ثم أدخل المبلغين. سترى بعدها إن كان المبلغ مطابقًا.')}</p><CashFields value={v} onChange={setV} labels={[t('Dollars counted', 'الدولار المعدود'), t('Pounds counted', 'الليرة المعدودة')]} />
        <Button tone="danger" disabled={!counted || busy} onClick={() => run(async () => { if (counted && await send({ type: 'drawer.close', counted }, ['Drawer closed.', 'أُغلق الدرج.'])) setDone(drawer.id) })}>{t('Close my drawer', 'أغلق درجي')}</Button></div>}
    </Dialog>
  )
}
const Cashes = ({ cash }: { cash: Cash }) => <>{cash.USD !== 0 && <Money minor={cash.USD} />}{cash.USD !== 0 && cash.LBP !== 0 && ' · '}{cash.LBP !== 0 && <Money minor={cash.LBP} currency="LBP" />}</>
export { Cashes }
/** For the drawer of somebody who went home without counting. */
export function CloseForDialog({ drawer, name, onClose }: { drawer: Drawer; name: string; onClose: () => void }) {
  const t = useT(), send = useSend(), [v, setV] = useState({ usd: '', lbp: '' }), counted = v.usd !== '' && v.lbp !== '' ? cashOf(v) : null
  return (
    <ReasonDialog title={t(`Count and close the drawer of ${name}?`, `عدّ درج ${name} وإغلاقه؟`)} effect={t(`${name} cannot take cash from this drawer any more. Count everything inside first.`, `لن يتمكن ${name} من استلام النقد في هذا الدرج. عدّ كل ما بداخله أولًا.`)} action={t('Close this drawer', 'أغلق هذا الدرج')} reasons={[['Went home without counting', 'غادر دون عدّ النقد'], ['Is ill', 'مريض']]} ready={!!counted} onClose={onClose}
      onConfirm={(reason) => (counted ? send({ type: 'drawer.closeFor', id: drawer.id, counted, reason }, ['Drawer closed.', 'أُغلق الدرج.']) : false)}>
      <CashFields value={v} onChange={setV} labels={[t('Dollars counted', 'الدولار المعدود'), t('Pounds counted', 'الليرة المعدودة')]} />
    </ReasonDialog>
  )
}
export function Difference({ has, counted }: { has: Cash; counted: Cash }) {
  const t = useT(), d = { USD: counted.USD - has.USD, LBP: counted.LBP - has.LBP }
  return d.USD === 0 && d.LBP === 0 ? <p className="note"><Icon name="check" />{t('It matches exactly.', 'المبلغ مطابق تمامًا.')}</p> : <p className="note note-warn"><Icon name="alert" /><span>{t('Difference', 'الفرق')}: <Cashes cash={d} /></span></p>
}
