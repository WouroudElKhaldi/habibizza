'use client'
import { useState } from 'react'
import { tablesByPlace, tableState, type World } from '@/lib/api'
import { useCan, useFloorView, useNow, usePick, useT, useWorld } from '@/lib/store'
import { nextStages } from '@/lib/api'
import { followedOrder } from '@/lib/follow'
import { CallRow, FloorTile, isWaitingApproval, TableSheet } from '@/orders/TableSheet'
import { DrawerDialog, useMyDrawer } from '@/orders/Pay'
import { live } from '@/orders/order'
import { FloorNow } from '@/orders/FloorNow'
import { NewOrder, TableOrders } from '@/orders/TableOrders'
import { Button, Empty, Icon, Segmented } from '@/ui'
import { ShiftButton } from '@/shell/Shell'
import { Connected } from '@/lib/connect'
import { waiterSource } from '@/office/floor-source'

const tableOf = (w: World, sessionId?: string) => (sessionId ? w.tables.find((x) => x.sessionId === sessionId)?.id : undefined)

export default function WaiterPage() { return <Connected make={waiterSource}><Waiter /></Connected> }
function Waiter() {
  const t = useT(), w = useWorld(), can = useCan(), now = useNow(), drawer = useMyDrawer(), say = usePick(), [kept, setView] = useFloorView(), view = kept === 'list' || kept === 'orders' ? kept : 'plan', [ordering, setOrdering] = useState(false)
  const [open, setOpen] = useState<{ id: string; pay?: boolean } | null>(() => { const id = tableOf(w, w.orders.find((o) => o.id === followedOrder())?.sessionId); return id ? { id, pay: location.search.includes('pay=1') } : null }), [cash, setCash] = useState(false)
  const calls = w.calls.filter((c) => !c.done && w.sessions[c.sessionId]).sort((a, b) => a.at - b.at)
  const approve = w.tables.filter((x) => { const s = x.sessionId ? w.sessions[x.sessionId] : undefined; return s && isWaitingApproval(w.orders, s) })
  const ready = w.orders.filter((o) => o.fulfilment === 'DINE_IN' && live(o).some((l) => l.stage === 'READY' && nextStages(w, l, now).on === 'SERVED'))
  const show = (id: string | undefined, pay = false) => { if (id) setOpen({ id, pay }) }
  return (
    <div className="floor">
      {(calls.length > 0 || approve.length > 0 || ready.length > 0) && (
        <section className="calls" aria-label={t('Needs you now', 'بحاجة إليك الآن')}>
          {approve.map((x) => <button key={x.id} type="button" className="call" onClick={() => show(x.id)}><Icon name="people" size="lg" /><span className="grow label">{t(`Table ${x.number}: approve the first round`, `طاولة ${x.number}: وافق على الجولة الأولى`)}</span><Icon name="next" /></button>)}
          {calls.map((c) => <CallRow key={c.id} call={c} withTable onPay={() => show(tableOf(w, c.sessionId), true)} />)}
          {ready.map((o) => <button key={o.id} type="button" className="call" onClick={() => show(tableOf(w, o.sessionId))}><Icon name="slice" size="lg" /><span className="grow label">{t(`Table ${o.tableNumber}: dishes are ready to carry`, `طاولة ${o.tableNumber}: أطباق جاهزة للتقديم`)}</span><Icon name="next" /></button>)}
        </section>
      )}
      {w.tables.length > 0 && <div className="take-order"><Button tone="primary" icon="plus" onClick={() => setOrdering(true)}>{t('New order', 'طلب جديد')}</Button><Segmented label={t('Show the tables as', 'اعرض الطاولات كـ')} value={view} onChange={setView} options={[{ value: 'plan', label: t('Plan', 'مخطط') }, { value: 'orders', label: t('Orders', 'الطلبات') }, { value: 'list', label: t('List', 'قائمة') }]} /></div>}
      {view === 'plan' && w.tables.length > 0 && <FloorNow onOpen={show} />}
      {view === 'orders' && <TableOrders onOpen={show} />}
      {tablesByPlace(w).filter((g) => view === 'list' || (view === 'plan' && !g.place)).map(({ place, tables: list }) => { return list.length > 0 && (
        <section key={place?.[0] ?? ''}><h2>{place ? say(place) : t('Not on the plan yet', 'ليست على المخطط بعد')} <span className="small muted">{t(`${list.filter((x) => tableState(w, x) === 'FREE').length} free`, `${list.filter((x) => tableState(w, x) === 'FREE').length} فارغة`)}</span></h2><div className="floor-grid">{list.map((x) => <FloorTile key={x.id} table={x} onOpen={() => show(x.id)} />)}</div></section>
      ) })}
      {!w.tables.length && <Empty icon="table" title={t('No tables yet. A manager adds them under Tables and QR.', 'لا طاولات بعد. يضيفها المدير من صفحة الطاولات والرموز.')} />}
      <div className="wrap">{can('payments.take') && <Button icon="till" onClick={() => setCash(true)}>{drawer ? t('My drawer', 'درجي') : t('Open my drawer', 'افتح درجي')}</Button>}<ShiftButton /></div>
      {open && <TableSheet key={open.id + String(open.pay)} tableId={open.id} start={open.pay ? 'pay' : 'dishes'} onClose={() => setOpen(null)} />}
      {ordering && <NewOrder onClose={() => setOrdering(false)} />}
      {cash && <DrawerDialog {...(drawer ? { drawer } : {})} onClose={() => setCash(false)} />}
    </div>
  )
}
