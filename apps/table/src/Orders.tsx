'use client'
import type { OrderStatus, Stage } from '@hbz/fixtures'
import { Avatar, Button, Empty, HalalMark, Notice, Steps } from '@hbz/ui'
import { useSeat, useWords } from './context'
import { dishName, halalOfLine } from './data'

const step: Record<Stage, number> = { QUEUED: 0, OVEN: 1, SLICE: 1, PACK: 1, READY: 2, SERVED: 3 }
const stopped: OrderStatus[] = ['REJECTED', 'CANCELLED', 'REFUNDED']
export function Orders({ onMenu }: { onMenu: () => void }) {
  const { world, session } = useSeat()
  const { lang, t, tx } = useWords()
  const rounds = world.orders.filter((o) => o.sessionId === session.id).sort((a, b) => (b.round ?? 0) - (a.round ?? 0) || b.createdAt - a.createdAt)
  const names = [t('Waiting', 'انتظار'), t('Oven', 'الفرن'), t('Ready', 'جاهز'), t('Served', 'على الطاولة')]
  return (
    <section className="page" aria-labelledby="orders">
      <h1 id="orders">{t('Our dishes', 'أطباقنا')}</h1>
      {rounds.length === 0 && <Empty title={t('Nothing sent yet', 'لم يُرسل شيء بعد')} text={t('Send your basket and follow every dish here.', 'أرسل السلة وتابع كل طبق هنا.')} action={<Button onClick={onMenu}>{t('See the menu', 'افتح القائمة')}</Button>} />}
      {rounds.map((o) => (
        <section key={o.id} className="round">
          <h2>{o.round ? t(`Round ${o.round}`, `الجولة ${o.round}`) : t('From the waiter', 'من النادل')} <small className="ui-num">#{o.number}</small></h2>
          {o.status === 'PENDING' && <Notice icon="clock">{t('Waiting for the waiter to say yes.', 'بانتظار موافقة النادل.')}</Notice>}
          {stopped.includes(o.status)
            ? <Notice icon="no" tone="danger">{o.status === 'REJECTED' ? t('The kitchen could not take this round.', 'تعذّر على المطبخ قبول هذه الجولة.') : t('This round was cancelled.', 'أُلغيت هذه الجولة.')} {o.history.findLast((h) => h.reason)?.reason}</Notice>
            : <ul>{o.lines.map((l) => {
              const g = session.guests.find((x) => x.id === l.guestId), halal = halalOfLine(l)
              return (
                <li key={l.id} className={l.voided ? 'voided' : ''}>
                  <div>{g && <Avatar small name={g.name} color={g.color} />}<b>{l.qty > 1 && <><span className="ui-num">{l.qty} ×</span>{' '}</>}{tx(dishName(world, l))}</b><span>{l.guestName ?? g?.name}</span></div>
                  {halal.status !== 'HALAL' && <HalalMark halal={halal} lang={lang} />}
                  {l.voided ? <p>{t('Taken off the bill', 'أُزيل من الفاتورة')}</p> : <Steps names={names} at={o.status === 'DELIVERED' ? 3 : step[l.stage]} label={t(`${l.name[0]}: ${names[step[l.stage]]}`, `${l.name[1]}: ${names[step[l.stage]]}`)} />}
                </li>
              )
            })}</ul>}
        </section>
      ))}
      {rounds.length > 0 && <Button look="dark" icon="plus" onClick={onMenu}>{t('Order another round', 'اطلبوا جولة أخرى')}</Button>}
    </section>
  )
}
