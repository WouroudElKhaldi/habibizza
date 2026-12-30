'use client'
import { useMemo, useState } from 'react'
import { guestFloors, nameOf, placesToFind, spotOfTable, type Call } from '@hbz/fixtures'
import { Button, Icon, Pill, PlanMap, Sheet, type IconName } from '@hbz/ui'
import { useSeat, useWords } from './context'
import { hoursOf, openAllDay } from './words'

export function Help({ onClose }: { onClose: () => void }) {
  const { world, session, me, send, say } = useSeat()
  const { t } = useWords()
  const kinds: [Call['kind'], IconName, string][] = [['WAITER', 'bell', t('Call the waiter', 'نادِ النادل')], ['WATER', 'water', t('Water, please', 'ماء من فضلك')], ['BILL', 'bill', t('Bring the bill', 'أحضر الفاتورة')]]
  return (
    <Sheet title={t('How can we help?', 'كيف نساعدك؟')} close={t('Close', 'إغلاق')} onClose={onClose}>
      <div className="stack">
        {kinds.map(([kind, icon, text]) => {
          const waiting = world.calls.some((c) => c.sessionId === session.id && c.kind === kind && !c.done && !c.shareId)
          return <Button key={kind} look="quiet" icon={icon} disabled={waiting} onClick={() => { if (send({ type: 'call.add', sessionId: session.id, guestId: me.id, kind }).ok) { say(t('The waiter knows. Coming!', 'وصل الطلب إلى النادل. قادم!')); onClose() } }}>{text}{waiting && <><Icon name="check" size="sm" />{t('On the way', 'في الطريق')}</>}</Button>
        })}
        <Around />
        <Restaurant />
      </div>
    </Sheet>
  )
}
/** Until when it is open, and the number to call. */
function Restaurant() {
  const { world } = useSeat(), { t } = useWords(), hours = hoursOf(world), phone = world.settings.contactPhone
  return <>
    <h3>{t('The restaurant', 'المطعم')}</h3>
    <p>{t('Open today:', 'مفتوح اليوم:')} {hours.length ? hours.map(([a, b]) => <span key={a} className="ui-num">{a}–{b} </span>) : openAllDay(world) ? t('all day', 'طوال اليوم') : t('closed', 'مغلق')}</p>
    {phone && <a className="call" href={`tel:${phone.replace(/[^+\d]/g, '')}`}><Icon name="phone" />{t('Call us', 'اتصل بنا')} <span className="ui-num">{phone}</span></a>}
  </>
}
/** Your table on the plan, and the way to the toilets and other places. It says nothing about the other tables. */
function Around() {
  const { world, table } = useSeat(), { t, tx, lang } = useWords()
  const plan = useMemo(() => ({ plan: { ...world.plan, floors: guestFloors(world.plan) } }), [world.plan]), floors = plan.plan.floors
  const mine = spotOfTable(plan.plan, table.id), here = mine ? floors.indexOf(mine.floor) : 0, places = useMemo(() => placesToFind(floors, here), [floors, here])
  const [focus, setFocus] = useState(mine && { id: mine.spot.id, n: 0 })
  const at = floors.find((f) => f.spots.some((s) => s.id === focus?.id)), wanted = at?.spots.find((s) => s.id === focus?.id)
  if (!floors.length || (!mine && !places.length)) return null
  const show = (id: string) => setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 })), yours = t('Your table', 'طاولتك')
  return <>
    <h3>{t('Find your way', 'اعرف طريقك')}</h3>
    <div className="wrap">
      {mine && <Pill on={focus?.id === mine.spot.id} onClick={() => show(mine.spot.id)}>{yours}</Pill>}
      {places.map((e) => { const first = e.spots[0]; return first && <Pill key={e.name[0]} on={e.spots.some((x) => x.spot.id === focus?.id)} onClick={() => show(first.spot.id)}>{tx(e.name)}</Pill> })}
    </div>
    {at && wanted && <p role="status">{wanted.id === mine?.spot.id ? yours : tx(nameOf(wanted))}{t(', ', '، ')}{tx(at.name)}</p>}
    <PlanMap floors={floors} lang={lang} start={here} least={0.4} {...(focus ? { focus } : {})} table={(id) => { const x = world.tables.find((y) => y.id === id); return x && { number: x.number, seats: x.seats, label: id === table.id ? yours : t(`Table ${x.number}`, `طاولة ${x.number}`), ...(id === table.id ? { badge: t('You', 'أنت') } : {}) } }} />
  </>
}
