'use client'
import { useState } from 'react'
import { counted, guests, billOf, tablesByPlace, tableState, type Session, type Table, type World } from '@/lib/api'
import { clock, isToday, minutesSince } from '@/lib/format'
import { useCan, useLang, useNow, usePick, useT, useWorld } from '@/lib/store'
import { Button, Card, Chip, cx, Dialog, Empty, Money, Search, Segmented } from '@/ui'
import { FloorNow } from './FloorNow'
import { DishRow } from './Line'
import { live, methodName } from './order'
import { Receipt } from './Pay'
import { AddDishes, isWaitingApproval, stateName } from './TableSheet'

const ordersOf = (w: World, s: Session) => w.orders.filter((o) => o.sessionId === s.id && !['CANCELLED', 'REJECTED'].includes(o.status)).sort((a, b) => a.createdAt - b.createdAt)

/** Every table with guests, side by side: what it ordered, how far each dish is, and what is still to pay. */
export function TableOrders({ onOpen, till }: { onOpen: (tableId: string, pay: boolean) => void; /** At the till the money comes first. */ till?: boolean }) {
  const t = useT(), w = useWorld(), open = w.tables.filter((x) => x.sessionId && w.sessions[x.sessionId])
  if (!open.length) return <Empty icon="table" title={t('Nobody is sitting down right now.', 'لا أحد يجلس الآن.')} />
  return <div className="cards">{open.map((x) => <TableCard key={x.id} table={x} onOpen={onOpen} {...(till ? { till } : {})} />)}</div>
}
function TableCard({ table: x, onOpen, till }: { table: Table; onOpen: (tableId: string, pay: boolean) => void; till?: boolean }) {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow(), can = useCan(), [adding, setAdding] = useState(false), [paper, setPaper] = useState(false)
  const s = x.sessionId ? w.sessions[x.sessionId] : undefined
  if (!s) return null
  const orders = ordersOf(w, s), bill = billOf(w, s.id), state = tableState(w, x), approve = isWaitingApproval(w.orders, s)
  return (
    <article className="card" aria-label={t(`Table ${x.number}`, `طاولة ${x.number}`)}>
      <header className="row between"><div><h2>{t(`Table ${x.number}`, `طاولة ${x.number}`)}</h2><p className="muted small">{t(s.guests.length === 1 ? '1 guest' : `${s.guests.length} guests`, counted(s.guests.length, guests))} · {t(`${minutesSince(s.openedAt, now)} min`, `${minutesSince(s.openedAt, now)} د`)}</p></div><Chip tone={approve || state === 'NEEDS_HELP' ? 'bad' : state === 'BILL' ? 'gold' : 'plain'}>{approve ? t('Approve', 'بحاجة لموافقة') : say(stateName[state])}</Chip></header>
      {orders.length ? <ul>{orders.flatMap((o) => o.lines).map((l) => { const c = s.guests.find((g) => g.id === l.guestId)?.color; return <DishRow key={l.id} l={l} stage {...(c === undefined ? {} : { guestColor: c })} /> })}</ul> : <p className="muted">{t('Nothing ordered yet.', 'لا طلبات بعد.')}</p>}
      {s.basket.length > 0 && <p className="note">{t(`${s.basket.length} more in their basket, not sent yet.`, `${s.basket.length} في سلتهم ولم تُرسل بعد.`)}</p>}
      <div className="stack-s"><div className="row between total"><span>{t('Total', 'المجموع')}</span><Money minor={bill.dueMinor} /></div>{bill.paidMinor > 0 && <><div className="row between muted"><span>{t('Paid', 'المدفوع')}</span><Money minor={bill.paidMinor} /></div><div className="row between label"><span>{t('Left', 'المتبقي')}</span><Money minor={bill.remainingMinor} /></div></>}</div>
      <div className="wrap">
        {till ? <><Button tone="primary" icon="till" onClick={() => onOpen(x.id, true)}>{bill.remainingMinor > 0 ? t('Check out', 'الفاتورة والدفع') : t('Close the table', 'أغلق الطاولة')}</Button>{orders.length > 0 && <Button icon="print" onClick={() => setPaper(true)}>{t('Print the bill', 'اطبع الفاتورة')}</Button>}</> : <Button tone={approve ? 'primary' : 'dark'} onClick={() => onOpen(x.id, false)}>{approve ? t('Approve', 'وافق') : t('Open', 'افتح')}</Button>}
        {can('orders.create') && <Button icon="plus" onClick={() => setAdding(true)}>{t('Add', 'أضف')}</Button>}
        {!till && orders.length > 0 && <Button icon="bill" onClick={() => onOpen(x.id, true)}>{t('Bill', 'الفاتورة')}</Button>}
      </div>
      {adding && <AddDishes table={x} onClose={() => setAdding(false)} />}
      {paper && <Paper s={s} onClose={() => setPaper(false)} />}
    </article>
  )
}
function Paper({ s, onClose }: { s: Session; onClose: () => void }) {
  const t = useT()
  return <Dialog title={s.status === 'CLOSED' ? t('Receipt', 'الإيصال') : t('Bill', 'الفاتورة')} onClose={onClose} footer={<><Button onClick={onClose}>{t('Close', 'إغلاق')}</Button><Button tone="primary" icon="print" onClick={() => print()}>{t('Print', 'اطبع')}</Button></>}><Receipt session={s} /></Dialog>
}

/** The cashier's view of all tables: open bills, the plan, and what was paid today. */
export function Bills({ onOpen }: { onOpen: (tableId: string, pay: boolean) => void }) {
  const t = useT(), w = useWorld(), now = useNow(), [view, setView] = useState<'open' | 'plan' | 'done'>('open')
  const done = Object.values(w.sessions).filter((s) => s.status === 'CLOSED' && isToday(s.closedAt ?? 0, now) && ordersOf(w, s).length > 0).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))
  return (
    <div className="stack">
      <Segmented label={t('Bills', 'الفواتير')} value={view} onChange={setView} options={[{ value: 'open', label: t('Open bills', 'فواتير مفتوحة'), count: w.tables.filter((x) => x.sessionId).length }, { value: 'plan', label: t('Floor plan', 'مخطط المطعم') }, { value: 'done', label: t('Closed today', 'أُغلقت اليوم') }]} />
      {view === 'open' && <TableOrders till onOpen={onOpen} />}
      {view === 'plan' && <FloorNow onOpen={(id) => onOpen(id, true)} />}
      {view === 'done' && <Done list={done} />}
    </div>
  )
}
function Done({ list }: { list: Session[] }) {
  const t = useT(), say = usePick(), w = useWorld(), [lang] = useLang(), [q, setQ] = useState(''), [paper, setPaper] = useState<Session | null>(null)
  const number = (s: Session) => ordersOf(w, s)[0]?.tableNumber ?? '', found = list.filter((s) => [number(s), ...s.guests.map((g) => g.name)].some((x) => x.toLowerCase().includes(q.trim().toLowerCase())))
  if (!list.length) return <Empty icon="bill" title={t('No table has paid and left today.', 'لم تدفع أي طاولة وتغادر اليوم.')} />
  return (
    <Card>
      <Search value={q} onChange={setQ} label={t('Table or name', 'الطاولة أو الاسم')} />
      <ul>{found.map((s) => { const bill = billOf(w, s.id), ways = [...new Set(s.shares.filter((x) => x.status === 'PAID').map((x) => say(methodName[x.method])))]; return (
        <li key={s.id} className="dish-row"><div className="grow"><p className="label">{t(`Table ${number(s)}`, `طاولة ${number(s)}`)} · {s.guests.map((g) => g.name).join(t(', ', '، '))}</p><p className="small muted">{clock(s.closedAt ?? 0, lang)}{ways.length > 0 && ` · ${ways.join(t(', ', '، '))}`}</p>{bill.remainingMinor > 0 && <Chip tone="bad">{t('Written off', 'شُطب')} <Money minor={bill.remainingMinor} /></Chip>}</div><Money minor={bill.dueMinor} className="label" /><Button icon="print" onClick={() => setPaper(s)}>{t('Receipt', 'الإيصال')}</Button></li>) })}</ul>
      {!found.length && <p className="muted">{t('Nothing found.', 'لا نتائج.')}</p>}
      {paper && <Paper s={paper} onClose={() => setPaper(null)} />}
    </Card>
  )
}

/** For any table, busy or free: first the table, then the dishes. */
export function NewOrder({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), [table, setTable] = useState<Table | null>(null)
  if (table) return <AddDishes table={table} onClose={onClose} />
  return (
    <Dialog wide title={t('For which table?', 'لأي طاولة؟')} onClose={onClose}>
      {tablesByPlace(w).map((g) => <fieldset key={g.place?.[0] ?? ''}><legend>{g.place ? say(g.place) : t('Not on the plan yet', 'ليست على المخطط بعد')}</legend><div className="wrap">{g.tables.map((x) => <button key={x.id} type="button" className={cx('pill', x.sessionId && 'is-taken')} aria-label={`${t(`Table ${x.number}`, `طاولة ${x.number}`)}, ${say(stateName[tableState(w, x)])}`} onClick={() => setTable(x)}><b className="num">{x.number}</b><small className="muted">{say(stateName[tableState(w, x)])}</small></button>)}</div></fieldset>)}
    </Dialog>
  )
}
