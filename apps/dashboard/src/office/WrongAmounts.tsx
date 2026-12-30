'use client'
import { useState } from 'react'
import type { Schemas } from '@hbz/contracts'
import { refusal } from '@/lib/connect'
import { dayClock, payName } from '@/lib/format'
import { usePlaces } from '@/lib/places'
import { onceKey, staffApi as api } from '@/lib/staff'
import { useCan, useLang, useMoney, usePick, useT } from '@/lib/store'
import { Button, Card, Chip, Icon, ReasonDialog } from '@/ui'
import { toast } from '@/ui/toast'
import { labelOf } from './money-from-server'
import { useList } from './use-list'

type Payment = Schemas['StaffPayment']
/** Whish reported another amount than we asked for. Nobody can pay for that order until a person has sent the money back. */
export function WrongAmounts() {
  const { here } = usePlaces(), id = here?.branch.id
  return id ? <Those key={id} branchId={id} /> : null
}
function Those({ branchId }: { branchId: string }) {
  const { items, again, more } = useList((cursor, signal) => api.get('/staff/payments', { query: { branchId, toSendBack: true, limit: 20, ...(cursor ? { cursor } : {}) }, signal })), t = useT()
  if (!items?.length) return null
  return <><div className="cards">{items.map((p) => <One key={p.id} p={p} again={again} />)}</div>{more && <Button onClick={() => void more()}>{t('Show older', 'الأقدم')}</Button>}</>
}
function One({ p, again }: { p: Payment; again: () => Promise<void> }) {
  const t = useT(), say = usePick(), can = useCan(), money = useMoney(), [lang] = useLang(), [sure, setSure] = useState(false), came = p.toSendBack, about = say(payName(labelOf(p.label)))
  if (!came) return null
  const sum = money(came.amountMinor, came.currency), sent = async (reason: string) => {
    const wish = { type: 'payment.sent-back', id: p.id, ...came, reason }
    try { await onceKey(wish, (key) => api.post('/staff/payments/{id}/sent-back', { path: { id: p.id }, body: { ...came, reason }, key })) } catch (e) { toast({ text: refusal(e), tone: 'bad' }); return false }
    toast({ text: ['Saved as sent back.', 'سُجّل أن المبلغ أُعيد.'], tone: 'good' })
    await again()
    return true
  }
  return (
    <Card title={sum} end={<Chip tone="bad">{t('Wrong amount', 'مبلغ غير صحيح')}</Chip>}>
      <div><p className="label">{about}</p><p>{t(`We asked for ${money(p.amountMinor, p.currency)}, and ${sum} arrived.`, `طلبنا ${money(p.amountMinor, p.currency)} ووصل ${sum}.`)}</p><p className="small muted">{dayClock(Date.parse(p.createdAt), lang)}</p></div>
      <p className="note note-warn"><Icon name="alert" />{t('Nobody can pay for this until the money is sent back. It does not go back by itself.', 'لا يمكن الدفع لهذا قبل إعادة المبلغ. المبلغ لا يعود تلقائيًا.')}</p>
      {can('refunds.approve') ? <Button tone="dark" onClick={() => setSure(true)}>{t('I sent it back', 'أعدتُ المبلغ')}</Button> : <p className="muted">{t('A manager sends it back.', 'المدير يعيد المبلغ.')}</p>}
      {sure && <ReasonDialog title={t(`${sum} sent back?`, `هل أُعيد ${sum}؟`)} effect={t(`${about}. Only when ${sum} has really left. This cannot be undone.`, `${about}. فقط إذا أُرسل ${sum} فعلًا. لا يمكن التراجع عن ذلك.`)} action={t('It was sent back', 'أُعيد المبلغ')} reasons={[['Sent back in Whish', 'أُعيد عبر ويش'], ['Given back in cash', 'أُعيد نقدًا']]} onClose={() => setSure(false)} onConfirm={sent} />}
    </Card>
  )
}
