'use client'
import { useState, type FormEvent } from 'react'
import type { Schemas } from '@hbz/contracts'
import type { Text } from '@/lib/api'
import { refusal } from '@/lib/connect'
import { dayClock } from '@/lib/format'
import { fromServer } from '@/lib/server'
import { staffApi as api } from '@/lib/staff'
import { useBusy, useLang, usePick, useT } from '@/lib/store'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { useList } from '@/office/use-list'
import { Button, Card, Chip, Dialog, Empty, Segmented, type ChipTone } from '@/ui'
import { toast } from '@/ui/toast'

type Ticket = Schemas['StaffTicket']
type Review = Schemas['StaffReview']
const bad = (e: unknown) => { toast({ text: refusal(e), tone: 'bad' }); return false }
const isOver = (x: Ticket) => x.status === 'RESOLVED' || x.status === 'CLOSED'
const states: Record<Ticket['status'], [Text, ChipTone]> = { OPEN: [['New', 'جديدة'], 'warn'], IN_PROGRESS: [['Somebody is on it', 'قيد المتابعة'], 'info'], RESOLVED: [['Solved', 'حُلّت'], 'good'], CLOSED: [['Closed', 'مغلقة'], 'plain'] }

export default function SupportPage() {
  const t = useT()
  return fromServer ? <Support /> : <Empty icon="chat" title={t('The example has no messages and reviews.', 'لا رسائل ولا تقييمات في المطعم التجريبي.')} />
}
function Support() {
  const t = useT(), [tab, setTab] = useState<'messages' | 'reviews'>(() => (new URLSearchParams(location.search).get('tab') === 'reviews' ? 'reviews' : 'messages'))
  return (
    <Page intro={tab === 'messages' ? t('Questions and complaints from guests. Whoever left an email gets your answer there, the others you call.', 'أسئلة الضيوف وشكاواهم. من ترك بريدًا يصله جوابك عليه، والبقية تتصل بهم.') : t('A review shows on the menu only after you publish it. The stars of the dish follow at once.', 'لا يظهر التقييم في القائمة إلا بعد نشره. وتتغير نجوم الطبق فورًا.')}
      end={<Segmented label={t('Show', 'اعرض')} value={tab} onChange={(v) => { setTab(v); history.replaceState(null, '', '?tab=' + v) }} options={[{ value: 'messages', label: t('Messages', 'الرسائل') }, { value: 'reviews', label: t('Reviews', 'التقييمات') }]} />}>
      {tab === 'messages' ? <Messages /> : <Reviews />}
    </Page>
  )
}

function Messages() {
  const t = useT(), [done, setDone] = useState(false), list = useList<Ticket>((cursor, signal) => api.get('/staff/tickets', { query: { open: !done, limit: 50, ...(cursor ? { cursor } : {}) }, signal }), done ? 'done' : 'open')
  return <>
    <Segmented label={t('Which messages', 'أي رسائل')} value={done ? 'done' : 'open'} onChange={(v) => setDone(v === 'done')} options={[{ value: 'open', label: t('To do', 'للمتابعة') }, { value: 'done', label: t('Done', 'منتهية') }]} />
    <ListState list={list} icon="check" none={done ? t('Nothing is done yet.', 'لا شيء منتهٍ بعد.') : t('Nobody is waiting for an answer.', 'لا أحد ينتظر جوابًا.')}><div className="cards">{list.items?.map((x) => <Message key={x.id} x={x} again={list.again} />)}</div></ListState>
  </>
}
function Message({ x, again }: { x: Ticket; again: () => Promise<void> }) {
  const t = useT(), say = usePick(), [lang] = useLang(), [busy, run] = useBusy(), [answer, setAnswer] = useState(false), mail = x.contact.includes('@'), [state, tone] = states[x.status]
  const to = async (status: Ticket['status'], done: Text, reply?: string) => { try { await api.patch('/staff/tickets/{id}', { path: { id: x.id }, body: { status, ...(reply ? { reply } : {}) } }) } catch (e) { return bad(e) } await again(); toast({ text: done, tone: 'good' }); return true }
  return (
    <Card title={<bdi>{x.subject}</bdi>} end={<Chip tone={tone}>{say(state)}</Chip>}>
      <p className="small muted">{x.customerName && <><bdi>{x.customerName}</bdi> · </>}{x.orderNumber && <><span className="num">#{x.orderNumber}</span> · </>}<span className="num">{dayClock(Date.parse(x.createdAt), lang)}</span></p>
      <p className="long-text"><bdi>{x.message}</bdi></p>
      <a className="btn btn-quiet" href={`${mail ? 'mailto' : 'tel'}:${x.contact}`}><bdi dir="ltr">{x.contact}</bdi></a>
      {x.reply && <div className="note"><div><b className="label">{t('Our answer', 'جوابنا')}{x.repliedAt && <span className="num"> · {dayClock(Date.parse(x.repliedAt), lang)}</span>}</b><p className="long-text"><bdi>{x.reply}</bdi></p></div></div>}
      <div className="wrap">{isOver(x) ? <Button disabled={busy} onClick={() => run(() => to('IN_PROGRESS', ['Open again.', 'فُتحت من جديد.']))}>{t('Open again', 'افتحها من جديد')}</Button> : <>
        {mail && <Button tone="primary" disabled={busy} onClick={() => setAnswer(true)}>{t('Answer', 'أجب')}</Button>}
        {x.status === 'OPEN' && <Button disabled={busy} onClick={() => run(() => to('IN_PROGRESS', ['Others see that somebody is on it.', 'يرى الآخرون أن هناك من يتابعها.']))}>{t('I take care of it', 'سأتابعها')}</Button>}
        <Button icon="check" disabled={busy} onClick={() => run(() => to('RESOLVED', ['Solved.', 'حُلّت.']))}>{t('Solved', 'حُلّت')}</Button>
      </>}</div>
      {answer && <Answer x={x} onClose={() => setAnswer(false)} onSend={(reply) => to('RESOLVED', ['Your answer is on its way.', 'جوابك في الطريق.'], reply)} />}
    </Card>
  )
}
function Answer({ x, onClose, onSend }: { x: Ticket; onClose: () => void; onSend: (reply: string) => Promise<boolean> }) {
  const t = useT(), [text, setText] = useState(''), [busy, run] = useBusy(), id = `answer-${x.id}`
  const send = (e: FormEvent) => { e.preventDefault(); if (text.trim()) run(async () => { if (await onSend(text.trim())) onClose() }) }
  return (
    <Dialog title={t('Answer by email', 'الجواب بالبريد')} sub={<bdi dir="ltr">{x.contact}</bdi>} onClose={onClose} footer={<Button tone="primary" type="submit" form={id} disabled={busy || !text.trim()}>{t('Send the answer', 'أرسل الجواب')}</Button>}>
      <form id={id} onSubmit={send} className="stack">
        <p className="long-text muted"><bdi>{x.message}</bdi></p>
        <div className="field"><label htmlFor={`${id}-text`}>{t('Your answer', 'جوابك')}</label><div className="input"><textarea id={`${id}-text`} rows={6} maxLength={2000} dir="auto" value={text} onChange={(e) => setText(e.target.value)} required /></div><p className="field-hint">{t('We add a greeting in English and Arabic. The message then counts as solved.', 'نضيف تحية بالإنجليزية والعربية، ثم تُحسب الرسالة محلولة.')}</p></div>
      </form>
    </Dialog>
  )
}

function Reviews() {
  const t = useT(), [status, setStatus] = useState<Review['status']>('PENDING'), list = useList<Review>((cursor, signal) => api.get('/staff/reviews', { query: { status, limit: 50, ...(cursor ? { cursor } : {}) }, signal }), status)
  const none = { PENDING: t('No review is waiting.', 'لا تقييم ينتظر.'), PUBLISHED: t('Nothing is published yet.', 'لم يُنشر شيء بعد.'), HIDDEN: t('Nothing is hidden.', 'لا شيء مخفي.') }
  return <>
    <Segmented label={t('Which reviews', 'أي تقييمات')} value={status} onChange={setStatus} options={[{ value: 'PENDING', label: t('Waiting', 'تنتظر') }, { value: 'PUBLISHED', label: t('On the menu', 'في القائمة') }, { value: 'HIDDEN', label: t('Hidden', 'مخفية') }]} />
    <ListState list={list} icon="check" none={none[status]}><div className="cards">{list.items?.map((r) => <ReviewCard key={r.id} r={r} again={list.again} />)}</div></ListState>
  </>
}
function ReviewCard({ r, again }: { r: Review; again: () => Promise<void> }) {
  const t = useT(), [lang] = useLang(), [busy, run] = useBusy()
  const to = (status: Review['status'], done: Text) => run(async () => { try { await api.patch('/staff/reviews/{id}', { path: { id: r.id }, body: { status } }) } catch (e) { bad(e); return } await again(); toast({ text: done, tone: 'good' }) })
  return (
    <Card title={t(r.productName, r.productNameAr ?? r.productName)} end={<span className="stars" role="img" aria-label={t(`${r.rating} of 5 stars`, `${r.rating} من 5 نجوم`)}>{'★'.repeat(r.rating)}<i>{'★'.repeat(5 - r.rating)}</i></span>}>
      <p className="small muted"><bdi>{r.authorName}</bdi>{r.orderNumber && <> · <span className="num">#{r.orderNumber}</span></>} · <span className="num">{dayClock(Date.parse(r.createdAt), lang)}</span></p>
      {r.comment ? <p className="long-text"><bdi>{r.comment}</bdi></p> : <p className="muted">{t('Only stars, no words.', 'نجوم فقط، بلا كلام.')}</p>}
      <div className="wrap">
        {r.status !== 'PUBLISHED' && <Button tone="primary" icon="check" disabled={busy} onClick={() => to('PUBLISHED', ['Everybody can read it now.', 'يمكن للجميع قراءته الآن.'])}>{t('Publish', 'انشره')}</Button>}
        {r.status !== 'HIDDEN' && <Button disabled={busy} onClick={() => to('HIDDEN', ['Hidden from the menu.', 'أُخفي من القائمة.'])}>{t('Hide', 'أخفِه')}</Button>}
      </div>
    </Card>
  )
}
