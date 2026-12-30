'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { Order, Text } from '@/lib/api'
import { speak } from '@/lib/speak'
import { getStore, useLang, usePick, useT, useWorld } from '@/lib/store'
import { Button, cx, Icon, Segmented } from '@/ui'
import { toast } from '@/ui/toast'
import { Device } from '../Device'
import { journeyOf, phoneOrder, tableOrder, type Screen } from '../journey'
import { demoTable } from '../tables'
import { TablePicker } from '../TablePicker'
import '../demo.css'

const screens = { desk: { as: 'order-desk', name: ['Online orders', 'الإنترنت'] }, waiter: { as: 'waiter', name: ['Waiter', 'النادل'] }, kitchen: { as: 'chef', name: ['Kitchen', 'المطبخ'] }, rider: { as: 'rider', name: ['Rider', 'السائق'] }, till: { as: 'cashier', name: ['Counter', 'الصندوق'] } } as const satisfies Record<Screen, { as: string; name: Text }>
type View = 'phone' | 'table' | 'staff'
type Shown = { on: Screen; as?: string; order?: string; pay?: boolean }

const cooks = (kitchen: 'AUTO' | 'STAFF') => { if (getStore().get().demo.kitchen !== kitchen) getStore().dispatch({ type: 'demo.set', patch: { kitchen } }) }
/** On this page people move the orders. Outside it the phone app works alone again, so an order there never gets stuck. */
function useStaffCooks() {
  useEffect(() => {
    const leave = () => cooks('AUTO')
    cooks('STAFF')
    addEventListener('pagehide', leave)
    return () => { removeEventListener('pagehide', leave); leave() }
  }, [])
}
const tableKey = 'hbz-demo-table'
/** The table page remembers its guest for the whole tab, also at the address of another table. */
const standUp = () => ['guest', 'session', 'tab', 'paying'].forEach((k) => sessionStorage.removeItem('hbz-' + k))
const never = () => () => {}

export default function Together() {
  const t = useT(), say = usePick(), w = useWorld(), [lang] = useLang()
  const [shown, setShown] = useState<Shown>({ on: 'kitchen' }), [view, setView] = useState<View>('phone'), show = (s: Shown) => { setShown(s); setView('staff') }, [round, setRound] = useState(0)
  // The first free table is chosen once: when guests sit down there, or the window reloads, the frame must stay on it.
  const [picked, setPicked] = useState(() => demoTable(w, sessionStorage.getItem(tableKey) ?? undefined).id)
  useEffect(() => sessionStorage.setItem(tableKey, picked), [picked])
  const [spoken, setSpoken] = useState<string>()
  useStaffCooks()
  useEffect(() => { speak(lang); setSpoken(lang) }, [lang])
  const bar = useSyncExternalStore(never, () => document.getElementById('plain-slot'), () => null)

  const table = demoTable(w, picked), phone = phoneOrder(w), dine = tableOrder(w, table.number)
  const staff = screens[shown.on], src = `/dashboard/${shown.on}?${new URLSearchParams({ as: shown.as ?? staff.as, ...(shown.order ? { order: shown.order } : {}), ...(shown.pay ? { pay: '1' } : {}) })}`
  const again = () => { getStore().dispatch({ type: 'demo.reset' }); cooks('STAFF'); standUp(); setPicked(demoTable(getStore().get()).id); setShown({ on: 'kitchen' }); setRound(round + 1); toast({ text: ['The restaurant is back to the start.', 'عاد المطعم إلى البداية.'], tone: 'good' }) }
  return (
    <main className="together">
      {bar && createPortal(<><p className="together-help">{t('Order on the phone or at the table, then follow the line above it.', 'اطلب من الهاتف أو من الطاولة، ثم اتبع السطر فوقه.')}</p><Button small icon="undo" onClick={again}><span className="together-word">{t('Start again', 'ابدأ من جديد')}</span></Button></>, bar)}
      <div className="together-tabs"><Segmented label={t('Show', 'اعرض')} value={view} onChange={setView} options={[{ value: 'phone', label: t('Phone', 'الهاتف') }, { value: 'table', label: t('Table', 'الطاولة') }, { value: 'staff', label: t('Staff', 'الموظفون') }]} /></div>
      <section className={cx(view === 'phone' && 'is-shown')} aria-label={t('Phone', 'الهاتف')}>
        <Track name={t('Phone', 'الهاتف')} o={phone} shown={shown} onShow={show} hint={t('Choose a pizza, then Add to order.', 'اختر بيتزا ثم أضفها إلى الطلب.')} />
        {spoken && <Device key={`${spoken}${round}`} name="phone" title={t('Phone app', 'تطبيق الهاتف')} src="/app" />}
      </section>
      <section className={cx(view === 'table' && 'is-shown')} aria-label={t('Table', 'الطاولة')}>
        <Track name={<TablePicker value={table} onChange={(id) => { standUp(); setPicked(id) }} />} o={dine} shown={shown} onShow={show} hint={table.sessionId ? t('Choose a dish, then send it from the basket.', 'اختر طبقًا ثم أرسله من السلة.') : t('Type a name and open the table.', 'اكتب اسمًا وافتح الطاولة.')} />
        {spoken && <Device key={`${spoken}${round}${table.id}`} name="table" title={t(`Table ${table.number}`, `طاولة ${table.number}`)} src={`/t/${table.token}`} />}
      </section>
      <section className={cx('together-staff', view === 'staff' && 'is-shown')} aria-label={t('Staff', 'الموظفون')}>
        <div className="track"><p className="track-name"><b>{t('Staff', 'الموظفون')}</b></p><Segmented label={t('Staff screen', 'شاشة الموظفين')} value={shown.on} onChange={(on) => setShown({ on })} options={(Object.keys(screens) as Screen[]).map((value) => ({ value, label: say(screens[value].name) }))} /></div>
        <iframe key={src + lang + round} name="staff" title={say(staff.name)} src={src} />
      </section>
    </main>
  )
}

/** One order from start to end: how far it is, what happens next, and who does it. */
function Track({ name, o, hint, shown, onShow }: { name: React.ReactNode; o: Order | undefined; hint: string; shown: Shown; onShow: (s: Shown) => void }) {
  const t = useT(), say = usePick(), w = useWorld()
  if (!o) return <div className="track"><div className="track-name">{typeof name === 'string' ? <b>{name}</b> : name}</div><ol className="track-steps" aria-hidden="true">{[1, 2, 3, 4, 5, 6].map((i) => <li key={i} />)}</ol><p className="track-now">{hint}</p></div>
  const j = journeyOf(w, o), on = j.on, here = shown.on === j.on && shown.order === o.id && !!shown.pay === !!j.pay
  return (
    <div className="track">
      <div className="track-name">{typeof name === 'string' ? <b>{name}</b> : name}<span className="num">#{o.number}</span></div>
      <ol className={cx('track-steps', j.stopped && 'is-stopped')} aria-label={t(`Order ${o.number}: ${say(j.steps[j.at] ?? ['', ''])}`, `الطلب ${o.number}: ${say(j.steps[j.at] ?? ['', ''])}`)}>{j.steps.map((s, i) => <li key={s[0]} className={cx(i <= j.at && 'is-done', i === j.at && 'is-now')}><span>{i === j.at ? say(s) : ''}</span></li>)}</ol>
      <div className="track-now" role="status"><p>{j.done && <Icon name="check" size="sm" />}{say(j.now)}</p>
        {on && <span className={cx(here && 'is-here')}><Button small tone="primary" onClick={() => onShow({ on, order: o.id, ...(j.as ? { as: j.as } : {}), ...(j.pay ? { pay: true } : {}) })}>{t('Show me', 'أرني')}</Button></span>}</div>
    </div>
  )
}
