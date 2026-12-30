'use client'
import { useEffect, useEffectEvent, useState } from 'react'
import { counted, guests, seats, billOf, newId, nextStages, quoteLines, tableState, toLbp, type Call, type Line, type Order, type OrderLine, type Session, type ShareMode, type Table, type TableState, type Text } from '@/lib/api'
import { minutesSince, toMinor } from '@/lib/format'
import { useBusy, useCan, useMoney, useNow, usePick, useSend, useT, useWorld } from '@/lib/store'
import { Avatar, Button, Chip, cx, Dialog, Empty, Field, Icon, Money, ReasonDialog, Segmented, Stepper, type ChipTone } from '@/ui'
import type { IconName } from '@/ui/icons'
import { DishRow } from './Line'
import { PayDialog, Receipt, type Due } from './Pay'
import { addLine, Draft, ProductGrid } from './PickSheet'
import { dishName, live, methodName } from './order'

export const stateName: Record<TableState, Text> = { FREE: ['Free', 'فارغة'], ORDERING: ['Ordering', 'يطلبون'], WAITING: ['Waiting', 'ينتظرون'], EATING: ['Eating', 'يأكلون'], BILL: ['Bill', 'الفاتورة'], NEEDS_HELP: ['Needs help', 'تحتاج مساعدة'] }
export const callName: Record<Call['kind'], Text> = { WAITER: ['wants a waiter', 'تطلب النادل'], WATER: ['wants water', 'تطلب الماء'], BILL: ['wants the bill', 'تطلب الفاتورة'], CASH: ['pays in cash', 'تدفع نقدًا'], CLEAN: ['wants the table cleaned', 'تطلب تنظيف الطاولة'], OTHER: ['asks for something', 'لديها طلب'] }
export const callIcon: Record<Call['kind'], IconName> = { WAITER: 'bell', WATER: 'drop', BILL: 'bill', CASH: 'money', CLEAN: 'table', OTHER: 'bell' }
export const voidReasons: Text[] = [['Guest changed their mind', 'غيّر الضيف رأيه'], ['Wrong dish', 'طبق خاطئ'], ['Quality problem', 'مشكلة في الجودة']]
const giftReasons: Text[] = [['They waited too long', 'انتظروا طويلًا'], ['Birthday', 'عيد ميلاد'], ['Something went wrong', 'حدث خطأ']]
export const isWaitingApproval = (orders: Order[], s: Session) => !s.approved && orders.some((o) => o.sessionId === s.id && o.status === 'PENDING')

export function FloorTile({ table, onOpen }: { table: Table; onOpen: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow()
  const s = table.sessionId ? w.sessions[table.sessionId] : undefined, state = tableState(w, table), bill = s && billOf(w, s.id), left = bill ? bill.remainingMinor - bill.reservedMinor : 0
  const approve = s && isWaitingApproval(w.orders, s)
  return (
    <button type="button" className={cx('floor-tile', `floor-${state}`, approve && 'floor-approve')} onClick={onOpen}>
      <span className="floor-no num">{table.number}</span>
      <b>{approve ? t('Approve', 'بحاجة لموافقة') : say(stateName[state])}</b>
      {s ? <span className="small">{t(`${s.guests.length} ${s.guests.length === 1 ? 'guest' : 'guests'}`, counted(s.guests.length, guests))} · <span className="num">{minutesSince(s.openedAt, now)}</span> {t('min', 'د')}</span> : <span className="small">{t(`${table.seats} seats`, counted(table.seats, seats))}</span>}
      {left > 0 && <Money minor={left} className="label" />}
    </button>
  )
}

export function TableSheet({ tableId: opened, onClose, start = 'dishes' }: { tableId: string; onClose: () => void; start?: 'dishes' | 'pay' }) {
  const t = useT(), w = useWorld(), send = useSend(), can = useCan(), now = useNow(), [busy, run] = useBusy()
  const [tableId, setTableId] = useState(opened) // follows the guests when they move
  const table = w.tables.find((x) => x.id === tableId), s = table?.sessionId ? w.sessions[table.sessionId] : undefined
  const [tab, setTab] = useState<'dishes' | 'pay' | 'table'>(start), [adding, setAdding] = useState(false), [name, setName] = useState(''), [closed, setClosed] = useState('')
  if (!table) return null
  const title = t(`Table ${table.number}`, `طاولة ${table.number}`)
  if (closed && w.sessions[closed]) return <Dialog title={t(`Table ${table.number} is free`, `الطاولة ${table.number} فارغة`)} onClose={onClose} footer={<><Button icon="print" onClick={() => print()}>{t('Print receipt', 'اطبع الإيصال')}</Button><Button tone="dark" onClick={onClose}>{t('Done', 'تم')}</Button></>}><Receipt session={w.sessions[closed]} /></Dialog>
  if (adding) return <AddDishes table={table} onClose={() => setAdding(false)} />
  if (!s) return (
    <Dialog title={title} sub={t(`Free · ${table.seats} seats`, `فارغة · ${counted(table.seats, seats)}`)} onClose={onClose} {...(can('tables.serve') ? { footer: <><Button icon="plus" onClick={() => setAdding(true)}>{t('Take an order', 'سجّل طلبًا')}</Button><Button tone="primary" disabled={busy} onClick={() => run(() => send({ type: 'party.open', tableId, name: name.trim() || t('Guest', 'ضيف') }, [`Table ${table.number} is open.`, `فُتحت الطاولة ${table.number}.`]))}>{t('Seat guests here', 'أجلس الضيوف هنا')}</Button></> } : {})}>
      <p>{t('Guests can scan the QR code themselves. For guests without a phone, open the table here.', 'يمكن للضيوف مسح الرمز بأنفسهم. ولمن لا يملك هاتفًا، افتح الطاولة من هنا.')}</p>
      <Field label={t('Name of the first guest', 'اسم أول ضيف')} value={name} onChange={(e) => setName(e.target.value)} />
    </Dialog>
  )
  const orders = w.orders.filter((o) => o.sessionId === s.id && !['CANCELLED', 'REJECTED'].includes(o.status)).sort((a, b) => a.createdAt - b.createdAt)
  const calls = w.calls.filter((c) => c.sessionId === s.id && !c.done), bill = billOf(w, s.id)
  return (
    <Dialog side title={title} sub={<>{t(`${s.guests.length} ${s.guests.length === 1 ? 'guest' : 'guests'} · open ${minutesSince(s.openedAt, now)} min · code`, `${counted(s.guests.length, guests)} · منذ ${minutesSince(s.openedAt, now)} د · الرمز`)} <b className="num">{s.code}</b></>} onClose={onClose}
      footer={tab === 'dishes' && can('orders.create') ? <Button tone="dark" icon="plus" onClick={() => setAdding(true)}>{t('Add dishes', 'أضف أطباقًا')}</Button> : undefined}>
      {isWaitingApproval(w.orders, s) && <div className="note note-warn approve"><div className="grow"><b>{t('First round waits for you', 'الجولة الأولى بانتظارك')}</b><p>{t('Is someone really sitting here? Then send it to the kitchen.', 'هل يجلس أحد هنا فعلًا؟ إذن أرسلها إلى المطبخ.')}</p></div><Button tone="primary" disabled={busy} onClick={() => run(() => send({ type: 'party.approve', sessionId: s.id }, ['Sent to the kitchen.', 'أُرسلت إلى المطبخ.']))}>{t('Yes, send', 'نعم، أرسل')}</Button></div>}
      {calls.map((c) => <CallRow key={c.id} call={c} onPay={() => setTab('pay')} />)}
      <Segmented label={title} value={tab} onChange={setTab} options={[{ value: 'dishes', label: t('Dishes', 'الأطباق') }, { value: 'pay', label: t('Bill', 'الفاتورة') }, { value: 'table', label: t('Table', 'الطاولة') }]} />
      {tab === 'dishes' && (orders.length ? orders.map((o) => <Round key={o.id} o={o} s={s} />) : <Empty icon="slice" title={t('Nothing ordered yet.', 'لا طلبات بعد.')} />)}
      {tab === 'dishes' && s.basket.length > 0 && <p className="note">{t(`${s.basket.length} more in their basket, not sent yet.`, `${s.basket.length} في سلتهم ولم تُرسل بعد.`)}</p>}
      {tab === 'pay' && <TableBill s={s} title={title} onClosed={() => setClosed(s.id)} />}
      {tab === 'table' && <TableTools s={s} table={table} left={bill.remainingMinor} onMoved={setTableId} onClosed={() => setClosed(s.id)} />}
    </Dialog>
  )
}

export function CallRow({ call, onPay, withTable }: { call: Call; onPay?: () => void; withTable?: boolean }) {
  const t = useT(), say = usePick(), send = useSend(), now = useNow(), [busy, run] = useBusy()
  return (
    <div className="call"><Icon name={callIcon[call.kind]} size="lg" /><div className="grow"><p className="label">{withTable ? t(`Table ${call.tableNumber}`, `طاولة ${call.tableNumber}`) + ' · ' : ''}{call.guestName} {say(callName[call.kind])}</p>{call.note && <p><bdi>“{call.note}”</bdi></p>}<p className="small">{minutesSince(call.at, now) ? t(`${minutesSince(call.at, now)} min ago`, `منذ ${minutesSince(call.at, now)} د`) : t('just now', 'الآن')}</p></div>
      {(call.kind === 'CASH' || call.kind === 'BILL') && onPay ? <Button tone="dark" onClick={onPay}>{t('Bill', 'الفاتورة')}</Button> : <Button tone="dark" icon="check" disabled={busy} onClick={() => run(() => send({ type: 'call.done', id: call.id }, ['Done.', 'تم.']))}>{t('Done', 'تم')}</Button>}</div>
  )
}

function Round({ o, s }: { o: Order; s: Session }) {
  const t = useT(), w = useWorld(), send = useSend(), can = useCan(), [busy, run] = useBusy(), [drop, setDrop] = useState<OrderLine | null>(null), [less, setLess] = useState(false)
  const color = (id?: string) => s.guests.find((g) => g.id === id)?.color
  return (
    <section>
      <div className="row between"><h3 className="muted">{t(`Round ${o.round ?? 1}`, `الجولة ${o.round ?? 1}`)}</h3>{can('orders.adjust') && o.quote.totalMinor > 0 && o.status !== 'PENDING' && <Button small icon="tag" onClick={() => setLess(true)}>{t('Discount', 'خصم')}</Button>}</div>
      <ul>{o.lines.map((l) => {
        const serve = l.stage === 'READY' && nextStages(w, l).on === 'SERVED' && can('tables.serve', 'kitchen.progress'), c = color(l.guestId)
        return <DishRow key={l.id} l={l} stage {...(c !== undefined ? { guestColor: c } : {})} end={!l.voided && (serve ? <Button tone="primary" disabled={busy} onClick={() => run(() => send({ type: 'line.stage', orderId: o.id, lineId: l.id, stage: 'SERVED' }, [`${dishName(l)[0]} served.`, `قُدّم ${dishName(l)[1]}.`]))}>{t('Served', 'قُدّم')}</Button> : can('orders.adjust') && !l.gift && o.status !== 'PENDING' ? <Button small onClick={() => setDrop(l)}>{t('Correct', 'تصحيح')}</Button> : null)} />
      })}</ul>
      {(o.adjustedMinor ?? 0) > 0 && <p className="small muted">{t('Taken off this round', 'خصم من هذه الجولة')}: <Money minor={o.adjustedMinor ?? 0} /></p>}
      {drop && <Correct o={o} l={drop} onClose={() => setDrop(null)} />}
      {less && <Discount o={o} onClose={() => setLess(false)} />}
    </section>
  )
}

/** One dish comes off the bill, or is made and costs nothing. */
function Correct({ o, l, onClose }: { o: Order; l: OrderLine; onClose: () => void }) {
  const t = useT(), send = useSend(), money = useMoney(), [gift, setGift] = useState(false), [en, ar] = dishName(l), price = money(l.totalMinor), table = o.tableNumber ?? ''
  return (
    <ReasonDialog title={t(en, ar)} reasons={gift ? giftReasons : voidReasons} onClose={onClose} action={gift ? t('Give it to them', 'قدّمه ضيافة') : t(`Void ${en}`, `إلغاء ${ar}`)}
      effect={gift ? t(`The kitchen still makes it. Table ${table} does not pay for it (${price}).`, `سيحضّره المطبخ كالمعتاد ولن تدفع الطاولة ${table} ثمنه (${price}).`) : t(`${en}, ${price}, table ${table} comes off the bill and off the kitchen screen.`, `سيُحذف ${ar} (${price}) من فاتورة الطاولة ${table} ومن شاشة المطبخ.`)}
      onConfirm={(reason) => send({ type: 'line.void', orderId: o.id, lineId: l.id, reason, ...(gift ? { gift } : {}) }, gift ? [`${en} is on the house.`, `${ar} ضيافة من المطعم.`] : [`${en} voided.`, `أُلغي ${ar}.`])}>
      <Segmented label={t('What to do', 'الإجراء')} value={gift ? 'gift' : 'void'} onChange={(v) => setGift(v === 'gift')} options={[{ value: 'void', label: t('Take it off', 'احذفه') }, { value: 'gift', label: t('On the house', 'ضيافة') }]} />
    </ReasonDialog>
  )
}
function Discount({ o, onClose }: { o: Order; onClose: () => void }) {
  const t = useT(), send = useSend(), money = useMoney(), [amount, setAmount] = useState(''), minor = toMinor(amount) ?? 0, most = o.quote.totalMinor, off = o.adjustedMinor ?? 0
  return (
    <ReasonDialog title={t(`Discount on round ${o.round ?? 1}`, `خصم على الجولة ${o.round ?? 1}`)} reasons={giftReasons} onClose={onClose} ready={minor > 0 && minor <= most} action={minor > 0 ? t(`Take off ${money(minor)}`, `اخصم ${money(minor)}`) : t('Take it off', 'اخصم')}
      effect={off > 0 ? t(`${money(off)} was already taken off this round. It costs ${money(most)} now.`, `خُصم ${money(off)} من هذه الجولة من قبل. قيمتها الآن ${money(most)}.`) : t(`This round costs ${money(most)}. Nothing was taken off yet.`, `قيمة هذه الجولة ${money(most)}. لم يُخصم منها شيء بعد.`)}
      onConfirm={(reason) => send({ type: 'order.discount', orderId: o.id, amountMinor: minor, reason }, ['Discount given.', 'تم الخصم.'])}>
      <Field label={t('How much', 'كم')} suffix="$" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} error={minor > most ? t(`At most ${money(most)}`, `الحد الأقصى ${money(most)}`) : null} />
    </ReasonDialog>
  )
}

/** Dishes, sides and drinks for a table. A free table is opened only when the order is really sent. */
export function AddDishes({ table: asked, onClose }: { table: Table; onClose: () => void }) {
  const t = useT(), w = useWorld(), table = w.tables.find((x) => x.id === asked.id) ?? asked /* as it is now, with the guests that just sat down */, post = useSend(), [busy, run] = useBusy(), [opening, setOpening] = useState(false), s = table.sessionId ? w.sessions[table.sessionId] : undefined, people = s?.guests ?? [], title = t(`Table ${table.number}`, `طاولة ${table.number}`), [guest, setGuest] = useState(people[0]?.id ?? ''), [name, setName] = useState(''), [lines, setLines] = useState<Line[]>([])
  const total = quoteLines(w, lines, { fulfilment: 'DINE_IN' }).totalMinor
  const order = async (to: Session) => { const first = to.guests[0]; if (first && await post({ type: 'staff.order', id: newId(), lines: lines.map((l) => (l.guestId ? l : { ...l, guestId: first.id })), fulfilment: 'DINE_IN', sessionId: to.id, contact: { name: first.name, phone: '' } }, [`Table ${table.number}: sent to the kitchen.`, `طاولة ${table.number}: أُرسل إلى المطبخ.`])) onClose() }
  // A free table is opened first. The dishes follow as soon as the party is there.
  const waits = opening && !!s?.guests.length, go = useEffectEvent(() => { if (!s) return; const id = s.guests[0]?.id ?? ''; setGuest(id); setLines((v) => v.map((l) => (l.guestId ? l : { ...l, guestId: id }))); void order(s).finally(() => setOpening(false)) })
  useEffect(() => { if (waits) go() }, [waits])
  const send = () => run(async () => { if (s) await order(s); else if (await post({ type: 'party.open', tableId: table.id, name: name.trim() || t('Guest', 'ضيف') })) setOpening(true) })
  return (
    <Dialog wide title={t(`Add to ${title}`, `إضافة إلى ${title}`)} onClose={onClose} footer={<Button tone="primary" disabled={!lines.length || busy || opening} end={<Money minor={total} />} onClick={send}>{t('Send to the kitchen', 'أرسل إلى المطبخ')}</Button>}>
      {!s && <><Field label={t('Name of the guest (optional)', 'اسم الضيف (اختياري)')} value={name} onChange={(e) => setName(e.target.value)} />{lines.length > 0 && <Draft lines={lines} onChange={setLines} />}</>}
      {people.length > 0 && <fieldset><legend>{t('Who is it for?', 'لمن؟')}</legend><div className="wrap">{people.map((g) => <button key={g.id} type="button" className={cx('pill', guest === g.id && 'is-on')} aria-pressed={guest === g.id} onClick={() => setGuest(g.id)}><Avatar name={g.name} color={g.color} />{g.name}</button>)}</div></fieldset>}
      {lines.length > 0 && people.map((g) => { const own = lines.filter((l) => l.guestId === g.id); return own.length > 0 && <section key={g.id}><h3 className="muted">{g.name}</h3><Draft lines={own} onChange={(n) => setLines([...lines.filter((l) => l.guestId !== g.id), ...n])} /></section> })}
      <ProductGrid onAdd={(l) => setLines((v) => addLine(v, guest ? { ...l, guestId: guest } : l))} />
    </Dialog>
  )
}

function TableBill({ s, title, onClosed }: { s: Session; title: string; onClosed: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), send = useSend(), [busy, run] = useBusy(), bill = billOf(w, s.id), [due, setDue] = useState<Due | null>(null), [people, setPeople] = useState(Math.max(2, s.guests.length)), [amount, setAmount] = useState('')
  const free = bill.remainingMinor - bill.reservedMinor /* what nobody has claimed yet: the only money staff may still collect */, tone: Record<string, ChipTone> = { PAID: 'good', LOCKED: 'warn' }
  /** Keeps a part of the bill for whoever pays it now, then asks for the money. */
  const take = (who: string, part: { mode: ShareMode; guestId: string; items?: { lineId: string; splitWith: number }[]; people?: number; amountMinor?: number }) => run(async () => { const shareId = newId(); if (await send({ type: 'share.make', sessionId: s.id, shareId, method: 'CASH_AT_TABLE', tipMinor: 0, ...part })) setDue({ title: `${title} · ${who}`, minor: 0, sessionId: s.id, shareId, mine: true }) })
  const drop = (d: Due) => { const sh = s.shares.find((x) => x.id === d.shareId); if (sh?.status === 'LOCKED' && d.mine) run(() => send({ type: 'share.drop', sessionId: s.id, shareId: sh.id })) }
  const open = (guestId: string) => bill.items.filter((i) => i.guestId === guestId && i.dueMinor > i.coveredMinor)
  const cents = Math.round(Number(amount) * 100)
  return (
    <div className="stack">
      <div className="bill-sum"><div><span>{t('Total', 'المجموع')}</span><Money minor={bill.dueMinor} /></div><div><span>{t('Paid', 'المدفوع')}</span><Money minor={bill.paidMinor} /></div><div className="bill-left"><span>{t('Left', 'المتبقي')}</span><Money minor={free} /><small><Money minor={toLbp(free, w.settings.rate)} currency={w.settings.secondCurrency} /></small>{bill.reservedMinor > 0 && <small>{t('Being paid now', 'يُدفع الآن')} <Money minor={bill.reservedMinor} /></small>}</div></div>
      {s.shares.length > 0 && <ul>{s.shares.map((x) => (
        <li key={x.id} className="dish-row"><Avatar name={x.label} color={s.guests.find((g) => g.id === x.guestId)?.color ?? 0} /><div className="grow"><p className="label">{x.label}</p><p className="small muted">{say(methodName[x.method])}{x.tipMinor > 0 && <> · {t('tip', 'إكرامية')} <Money minor={x.tipMinor} /></>}</p></div><Money minor={x.amountMinor + x.tipMinor} />
          {x.status === 'PAID' ? <Chip tone={tone[x.status] ?? 'plain'} icon="check">{t('Paid', 'مدفوع')}</Chip> : x.method === 'WHISH' ? <Chip tone="warn">{t('Paying now', 'يدفع الآن')}</Chip> : <Button tone="primary" onClick={() => setDue({ title: `${title}: ${x.label}`, minor: x.amountMinor + x.tipMinor, sessionId: s.id, shareId: x.id })}>{x.method === 'WHISH_QR' ? t('Check', 'تحقق') : t('Take cash', 'استلم')}</Button>}</li>
      ))}</ul>}
      {free > 0 ? <>
        <Button wide tone="primary" disabled={busy} end={<Money minor={free} />} onClick={() => take(t('everything', 'الكل'), { mode: 'FULL', guestId: s.guests[0]?.id ?? '' })}>{t('One person pays the rest', 'شخص واحد يدفع الباقي')}</Button>
        <fieldset><legend>{t('Only their own dishes', 'أطباقهم فقط')}</legend><div className="stack-s">{s.guests.map((g) => { const own = open(g.id); return own.length > 0 && <Button key={g.id} wide disabled={busy} end={<Money minor={own.reduce((a, i) => a + i.dueMinor - i.coveredMinor, 0)} />} onClick={() => take(g.name, { mode: 'BY_ITEM', guestId: g.id, items: own.map((i) => ({ lineId: i.lineId, splitWith: 1 })) })}>{g.name}</Button> })}</div></fieldset>
        <fieldset><legend>{t('Equal parts', 'حصص متساوية')}</legend><div className="row"><Stepper value={people} min={2} onChange={setPeople} label={t('People', 'الأشخاص')} /><Button className="grow" disabled={busy} onClick={() => { const g = s.guests.find((x) => !s.shares.some((y) => y.guestId === x.id)) ?? s.guests[0]; take(g?.name ?? '', { mode: 'EQUAL', guestId: g?.id ?? '', people }) }}>{t('Take one part', 'استلم حصة واحدة')}</Button></div></fieldset>
        <div className="row bottom"><Field className="grow" label={t('An amount', 'مبلغ محدد')} suffix="$" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /><Button disabled={!(cents > 0) || busy} onClick={() => { take(t('amount', 'مبلغ'), { mode: 'AMOUNT', guestId: s.guests[0]?.id ?? '', amountMinor: cents }); setAmount('') }}>{t('Take it', 'استلم')}</Button></div>
      </> : bill.dueMinor > 0 && bill.remainingMinor === 0 && <Button wide tone="primary" icon="check" disabled={busy} onClick={() => run(async () => { if (await send({ type: 'party.close', sessionId: s.id }, ['Table closed. Thank you!', 'أُغلقت الطاولة. شكرًا لكم!'])) onClosed() })}>{t('All paid: close the table', 'دُفع الكل: أغلق الطاولة')}</Button>}
      {due && <PayDialog due={due} onClose={() => { drop(due); setDue(null) }} />}
    </div>
  )
}

function TableTools({ s, table, left, onMoved, onClosed }: { s: Session; table: Table; left: number; onMoved: (tableId: string) => void; onClosed: () => void }) {
  const t = useT(), w = useWorld(), send = useSend(), [busy, run] = useBusy(), can = useCan(), money = useMoney(), [name, setName] = useState(''), [off, setOff] = useState(false)
  const free = w.tables.filter((x) => !x.sessionId), eaten = w.orders.some((o) => o.sessionId === s.id && live(o).some((l) => l.stage !== 'SERVED') && ['CONFIRMED', 'PREPARING'].includes(o.status))
  if (!can('tables.serve')) return <Empty icon="lock" title={t('A waiter looks after the table itself.', 'النادل يهتم بالطاولة نفسها.')} />
  return (
    <div className="stack">
      <fieldset><legend>{t('Guests', 'الضيوف')}</legend><div className="wrap">{s.guests.map((g) => <span key={g.id} className="pill"><Avatar name={g.name} color={g.color} />{g.name}{g.byStaff && <small className="muted">{t('no phone', 'بلا هاتف')}</small>}</span>)}</div></fieldset>
      <div className="row bottom"><Field className="grow" label={t('Someone joined without a phone', 'انضم شخص بلا هاتف')} value={name} onChange={(e) => setName(e.target.value)} /><Button disabled={!name.trim() || busy} onClick={() => run(async () => { if (await send({ type: 'guest.add', sessionId: s.id, name }, [`${name} joined.`, `انضم ${name}.`])) setName('') })}>{t('Add', 'أضف')}</Button></div>
      <fieldset><legend>{t('Move everyone to', 'انقل الجميع إلى')}</legend><div className="wrap">{free.map((x) => <button key={x.id} type="button" className="pill" disabled={busy} onClick={() => run(async () => { if (await send({ type: 'party.move', sessionId: s.id, tableId: x.id }, [`Moved to table ${x.number}.`, `نُقلوا إلى الطاولة ${x.number}.`])) onMoved(x.id) })}><span className="num">{x.number}</span><small className="muted">{t(`${x.seats} seats`, counted(x.seats, seats))}</small></button>)}</div></fieldset>
      {eaten && <p className="note note-warn">{t('The kitchen is still making something for this table.', 'ما زال المطبخ يحضّر شيئًا لهذه الطاولة.')}</p>}
      {left === 0 ? <Button tone="dark" icon="check" disabled={busy} onClick={() => run(async () => { if (await send({ type: 'party.close', sessionId: s.id }, ['Table closed.', 'أُغلقت الطاولة.'])) onClosed() })}>{t('Close the table', 'أغلق الطاولة')}</Button>
        : can('orders.adjust') ? <Button tone="danger" onClick={() => setOff(true)}>{t(`Close with ${money(left)} unpaid`, `إغلاق مع ${money(left)} غير مدفوعة`)}</Button>
        : <p className="muted">{t(`${money(left)} is still to pay. Only a manager can close the table before that.`, `ما زال ${money(left)} غير مدفوع. المدير فقط يمكنه إغلاق الطاولة قبل ذلك.`)}</p>}
      {off && <ReasonDialog title={t(`Write off ${money(left)}?`, `شطب ${money(left)}؟`)} effect={t(`Table ${table.number} closes and ${money(left)} is never collected.`, `ستُغلق الطاولة ${table.number} ولن يُحصّل مبلغ ${money(left)}.`)} action={t(`Write off ${money(left)}`, `شطب ${money(left)}`)} reasons={[['Guests left without paying', 'غادر الضيوف دون دفع'], ['On the house', 'ضيافة من المطعم']]} onClose={() => setOff(false)} onConfirm={async (reason) => { const ok = await send({ type: 'party.close', sessionId: s.id, reason }, ['Written off and closed.', 'شُطب المبلغ وأُغلقت الطاولة.']); if (ok) onClosed(); return ok }} />}
    </div>
  )
}
