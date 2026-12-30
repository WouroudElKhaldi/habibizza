'use client'
import { useEffect, useRef, useState } from 'react'
import { branchName, newId, sessionOf, type Action, type ErrorCode, type Line, type Pick, type Product } from '@hbz/fixtures'
import { Avatar, Button, Empty, Icon, IconButton, Notice, Skeleton, Snack, type IconName } from '@hbz/ui'
import { Basket } from './Basket'
import { Bill } from './Bill'
import { Builder } from './Builder'
import { SeatContext, useLanguage, useSeat, useWords, WordsContext, type Seat } from './context'
import { DemoPanel } from './DemoPanel'
import { errorText } from './errors'
import { Header } from './Header'
import { Help } from './Help'
import { Join } from './Join'
import { Menu } from './Menu'
import { Orders } from './Orders'
import { Pay } from './Pay'
import { usePresence } from './presence'
import { Receipt } from './Receipt'
import { branchAt, getStore, memory, useWorld } from './store'

type Message = { text: string; undo?: () => void; id: number }

export function TablePage({ token }: { token: string }) {
  const all = useWorld()
  const words = useLanguage()
  const { t, tx } = words
  const [guestId, setGuestId] = useState('')
  const [seatId, setSeatId] = useState('')
  const [demo, setDemo] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  // The code on the table says which restaurant this is. Everything below sees and changes only that one.
  const branch = all ? branchAt(all, token, seatId) : undefined, world = all && getStore().get(branch)
  const dispatch = (a: Action) => getStore().dispatch(a, branch)
  useEffect(() => {
    // Someone who opens the code of another table sits down there. The seat is only kept at the same address.
    const all = getStore().get(), seat = memory.get('session') ?? '', same = !!seat && sessionOf(getStore().get(branchAt(all, token, seat)), token)?.session?.id === seat
    // The waiter moved the party: another code, the same seat and the same payment.
    if (memory.get('at') !== token && !same) for (const k of ['session', 'paying', 'tab']) memory.drop(k)
    memory.set('at', token)
    const id = memory.get('guest') ?? newId()
    memory.set('guest', id)
    setGuestId(id); setSeatId(memory.get('session') ?? '')
    const key = (e: KeyboardEvent) => { if (e.ctrlKey && e.key === '.') { e.preventDefault(); setDemo((d) => !d) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [token])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(timer)
  }, [message])

  const at = world ? sessionOf(world, token) : undefined
  // The party keeps its seat when the waiter moves it to another table, or when the QR code is replaced.
  const kept = world && seatId ? world.sessions[seatId] : undefined
  const mine = kept?.guests.some((g) => g.id === guestId) ? kept : undefined
  const session = mine ?? at?.session
  const me = session?.guests.find((g) => g.id === guestId)
  const table = world?.tables.find((x) => x.id === session?.tableId) ?? at?.table
  const joined = me && session?.status === 'OPEN' ? session.id : ''
  useEffect(() => { if (joined) { memory.set('session', joined); setSeatId(joined) } }, [joined])

  const leave = () => { memory.drop('session'); memory.drop('paying'); memory.drop('tab'); setSeatId('') }
  const say = (text: string, undo?: () => void) => setMessage({ text, undo, id: Date.now() })
  const send: Seat['send'] = (a, handled = []) => {
    const r = dispatch(a)
    if (!r.ok && !handled.includes(r.code)) say(tx(errorText(r.code)))
    return r
  }
  const panel = demo && world && <DemoPanel world={world} session={session} dispatch={dispatch} onClose={() => setDemo(false)} onSeat={(id) => { memory.set('guest', id); memory.drop('paying'); setGuestId(id) }} />

  let body
  if (!world || !guestId || world.demo.screen === 'loading') body = <div className="page" role="status" aria-label={t('Loading', 'جارٍ التحميل')}><Skeleton /></div>
  else if (world.demo.screen === 'error') body = <Empty art={<Icon name="warn" size="xl" />} title={t('Something went wrong on our side.', 'حدث خطأ من جهتنا.')} action={<Button onClick={() => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })}>{t('Try again', 'حاول مرة أخرى')}</Button>} />
  else if (!table) body = <Empty art={<Icon name="no" size="xl" />} title={t('This QR code is no longer used', 'لم يعد هذا الرمز مستخدمًا')} text={tx(errorText('TABLE_INACTIVE'))} />
  else if (mine?.status === 'CLOSED') body = <Receipt world={world} session={mine} guestId={guestId} onAgain={leave} />
  else if (!session || !me) body = <Join world={world} place={world.branches.length > 1 ? tx(branchName(world)) : ''} table={table} session={session} onJoin={(name, code) => dispatch({ type: 'table.join', token, guestId, name, ...(code ? { code } : {}) })} />
  else body = <SeatContext value={{ world, table, session, me, send, say }}><Party key={session.id + me.id} /></SeatContext>

  return (
    <WordsContext value={words}>
      <div className="app">
        <Header look={world?.look.live.tokens} onDemo={() => setDemo(true)} />
        {body}
        {message && <div className="snacks"><Snack key={message.id} action={message.undo && <button type="button" onClick={() => { message.undo?.(); setMessage(null) }}>{t('Undo', 'تراجع')}</button>}>{message.text}</Snack></div>}
        {panel}
      </div>
    </WordsContext>
  )
}

type Tab = 'menu' | 'basket' | 'orders' | 'bill'
function Party() {
  const { world, table, session, me, send, say } = useSeat()
  const { t, tx } = useWords()
  const [tab, setTab] = useState<Tab>(() => (memory.get('tab') as Tab | null) ?? 'menu')
  const [open, setOpen] = useState<{ product: Product; line?: Line } | null>(null)
  const [help, setHelp] = useState(false)
  const [sending, setSending] = useState<{ version: number; seconds: number } | null>(null)
  const adding = usePresence(session.id, me.id, me.name, !!open)
  const go = (x: Tab) => { memory.set('tab', x); setTab(x); scrollTo(0, 0) }

  // Two things can send: the end of the seconds and leaving the page. The second one must stay silent, not complain about a changed basket.
  const sent = useRef(0)
  const sendRound = useRef((_version: number) => {})
  sendRound.current = (version) => {
    setSending(null)
    if (sent.current === version || !send({ type: 'round.send', sessionId: session.id, guestId: me.id, basketVersion: version }).ok) return
    sent.current = version
    go('orders')
  }
  useEffect(() => {
    if (!sending) return
    const timer = setTimeout(() => {
      if (sending.seconds > 1) return setSending({ ...sending, seconds: sending.seconds - 1 })
      sendRound.current(sending.version)
    }, 1000)
    return () => clearTimeout(timer)
  }, [sending])

  // Whoever leaves this page in those seconds meant to send. Only Undo stops it.
  useEffect(() => {
    if (!sending) return
    const leave = () => sendRound.current(sending.version)
    addEventListener('pagehide', leave)
    return () => removeEventListener('pagehide', leave)
  }, [sending])

  const add = (pick: Pick, qty: number, note?: string) => send({ type: 'basket.add', sessionId: session.id, line: { id: newId(), pick, qty, guestId: me.id, ...(note ? { note } : {}) } })
  const done = (pick: Pick, qty: number, note?: string) => {
    const line = open?.line
    const r = line ? send({ type: 'basket.edit', sessionId: session.id, guestId: me.id, line: { id: line.id, guestId: me.id, pick, qty, ...(note ? { note } : {}) } }) : add(pick, qty, note)
    if (!r.ok) return
    setOpen(null)
    say(line ? t('Changed.', 'تم التعديل.') : t('In the basket.', 'أُضيفت إلى السلة.'))
  }
  const share = session.shares.find((s) => s.guestId === me.id && s.status === 'LOCKED')
  const [hidden, setHidden] = useState('')
  // Somebody else took the part of a guest who was too slow, or the waiter gave it up: say it, the page of the payment just closes.
  const kept = useRef('')
  useEffect(() => {
    if (share) { kept.current = share.id; return }
    const id = kept.current
    kept.current = ''
    if (!id || session.shares.some((s) => s.id === id)) return
    const begun = memory.get('paying') === id
    memory.drop('paying')
    say(begun ? t('Your part of the bill was already taken. If money left your account, you get it back.', 'سبق أن دُفعت حصتك من الفاتورة. إن خُصم منك مبلغ فسيُعاد إليك.') : t('Your payment took too long, so your part is free again. Please look at the bill.', 'استغرق الدفع وقتًا طويلًا فأصبحت حصتك متاحة من جديد. راجع الفاتورة من فضلك.'))
  }, [share, session.shares]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = session.basket.reduce((n, l) => n + l.qty, 0)
  const tabs: [Tab, IconName, string][] = [['menu', 'slice', t('Menu', 'القائمة')], ['basket', 'bag', t('Basket', 'السلة')], ['orders', 'clock', t('Orders', 'الطلبات')], ['bill', 'bill', t('Bill', 'الفاتورة')]]
  return (
    <>
      <div className="party">
        <div><b>{t('Table', 'طاولة')} <span className="ui-num">{table.number}</span></b>{world.branches.length > 1 && <small>{tx(branchName(world))}</small>}<small>{t('Code for friends', 'رمز للأصدقاء')} <strong className="ui-num">{session.code}</strong></small></div>
        <div className="stackfaces">{session.guests.map((g) => <Avatar alone key={g.id} name={g.name} color={g.color} />)}</div>
        <IconButton icon="bell" look="dark" label={t('Help', 'مساعدة')} onClick={() => setHelp(true)} />
      </div>
      <main className="content">
        {world.demo.screen === 'offline' && <Notice icon="offline" tone="warning">{t('You are offline. Your basket is safe.', 'أنت غير متصل. سلتك محفوظة.')}</Notice>}
        {share && share.id === hidden && <div className="waiting"><Button look="quiet" icon="clock" onClick={() => setHidden('')}>{t('Your payment is waiting for the waiter', 'دفعتك بانتظار النادل')}</Button></div>}
        {tab === 'menu' && <Menu onOpen={(product) => setOpen({ product })} onQuickAdd={(_, pick) => { if (add(pick, 1).ok) say(t('In the basket.', 'أُضيفت إلى السلة.')) }} />}
        {tab === 'basket' && <Basket adding={adding} sending={!!sending} onMenu={() => go('menu')} onSend={() => setSending({ version: session.basketVersion, seconds: 5 })} onEdit={(line) => { const product = world.products.find((p) => p.id === line.pick.productId); if (product) setOpen({ product, line }) }} />}
        {tab === 'orders' && <Orders onMenu={() => go('menu')} />}
        {tab === 'bill' && <Bill onMenu={() => go('menu')} />}
      </main>
      <nav className="tabs" aria-label={t('Table pages', 'صفحات الطاولة')}>
        {sending && <div className="sending"><Snack action={<button type="button" onClick={() => setSending(null)}>{t('Undo', 'تراجع')}</button>}>{t('Sending to the kitchen…', 'جارٍ الإرسال إلى المطبخ…')} <span className="ui-num">{sending.seconds}</span></Snack></div>}
        <ul>{tabs.map(([k, icon, text]) => <li key={k}><button type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><span><Icon name={icon} size="lg" />{k === 'basket' && count > 0 && <em className="ui-num">{count}</em>}</span>{text}</button></li>)}</ul>
      </nav>
      {open && <Builder key={open.line?.id ?? open.product.id} product={open.product} line={open.line} onSwitch={(product) => setOpen({ product })} onClose={() => setOpen(null)} onDone={done} />}
      {help && <Help onClose={() => setHelp(false)} />}
      {share && share.id !== hidden && <Pay key={share.id} share={share} onHide={() => setHidden(share.id)} onDrop={() => { kept.current = '' }} />}
    </>
  )
}
