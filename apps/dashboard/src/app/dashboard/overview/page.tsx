'use client'
import Link from 'next/link'
import { counted, orderTitle } from '@/lib/api'
import { minutesSince } from '@/lib/format'
import { setBranch, useCan, useNow, usePick, useT, useWorld } from '@/lib/store'
import { DayBars, Page, Ranked, Stat } from '@/office/parts'
import { Connected } from '@/lib/connect'
import { lateNow } from '@/office/report'
import { useBranchDays, useReport } from '@/office/use-report'
import { overviewSource } from '@/office/work-source'
import { whereTo } from '@/orders/order'
import { Button, Card, Chip, Empty, Icon, Money, Skeleton } from '@/ui'

export default function OverviewPage() { return <Connected make={overviewSource}><Overview /></Connected> }
function Overview() {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow(), can = useCan(), sees = can('reports.read'), branches = useBranchDays(sees)
  const day = useReport(1, sees), { r } = day, { r: week } = useReport(7, sees), late = lateNow(w, now)
  const running = w.orders.filter((o) => ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status)), refunds = w.refunds.filter((x) => x.status === 'REQUESTED').length
  const best = week?.dishes.slice(0, 6) ?? []
  return (
    <Page>
      <div className="stats">
        <Stat label={t('Sales today', 'مبيعات اليوم')} value={r ? <Money minor={r.sales} /> : '–'} note={r && r.tips > 0 && <>{t('plus tips', 'وإكراميات')} <Money minor={r.tips} /></>} />
        <Stat label={t('Orders today', 'طلبات اليوم')} value={r?.orders ?? '–'} note={r && r.orders > 0 && <>{t('average', 'المعدل')} <Money minor={r.average} /></>} />
        <Stat label={t('Order to ready', 'من الطلب إلى الجهوزية')} value={!r || r.minutes === null ? '–' : t(`${r.minutes} min`, `${r.minutes} د`)} note={t(`goal ${w.settings.prepMin} min`, `الهدف ${w.settings.prepMin} د`)} />
        <Stat label={t('Late right now', 'متأخرة الآن')} value={late.length} note={late.length ? late.map((o) => `#${o.number}`).join(', ') : t('all on time', 'كلها في الوقت')} {...(late.length ? { tone: 'bad' as const } : {})} />
      </div>
      {day.failed && <p className="note note-warn"><Icon name="alert" /><span className="grow">{t('The figures did not arrive.', 'لم تصل الأرقام.')}</span><Button small onClick={day.again}>{t('Try again', 'حاول مجددًا')}</Button></p>}
      {branches.length > 1 && <Card title={t('Every branch today', 'كل الفروع اليوم')} end={<Money minor={branches.reduce((a, x) => a + x.sales, 0)} className="price" />}><div className="table-wrap"><table><thead><tr><th>{t('Branch', 'الفرع')}</th><th className="end">{t('Sales', 'المبيعات')}</th><th className="end">{t('Orders', 'الطلبات')}</th>{branches.some((b) => b.late !== undefined) && <th className="end">{t('Late now', 'متأخرة الآن')}</th>}<th /></tr></thead><tbody>{branches.map((b) => <tr key={b.id}><td className="label">{say(b.name)}</td><td className="end"><Money minor={b.sales} /></td><td className="end num">{b.orders}</td>{b.late !== undefined && <td className={b.late ? 'end num danger' : 'end num'}>{b.late}</td>}<td className="end">{b.id === w.branch ? <Chip tone="brand">{t('Shown here', 'المعروض هنا')}</Chip> : <Button small onClick={() => setBranch(b.id)}>{t('Open', 'افتح')}</Button>}</td></tr>)}</tbody></table></div></Card>}
      {refunds > 0 && can('refunds.approve') && <Link href="/dashboard/money?tab=refunds" className="note note-warn go"><Icon name="money" /><span className="grow label">{t(refunds === 1 ? 'One refund waits for a second person.' : `${refunds} refunds wait for a second person.`, `${counted(refunds, ['استرداد واحد', 'استردادان', 'استردادات', 'استردادًا'])} بانتظار شخص ثانٍ.`)}</span><Icon name="next" /></Link>}
      <div className="split">
        <Card title={t('Sales, last 7 days', 'المبيعات، آخر 7 أيام')} end={week && <Money minor={week.sales} className="price" />}>{!week ? <Skeleton rows={4} /> : week.sales ? <DayBars days={week.byDay} label={t('Sales per day', 'المبيعات اليومية')} /> : <Empty icon="chart" title={t('No sales yet. They show up here with the first payment.', 'لا مبيعات بعد. ستظهر هنا مع أول دفعة.')} />}</Card>
        <Card title={t('Best sellers this week', 'الأكثر مبيعًا هذا الأسبوع')}>{!week ? <Skeleton rows={4} /> : best.length ? <Ranked rows={best.map((d) => ({ key: d.name[0], name: say(d.name), size: d.n, value: d.n }))} /> : <Empty icon="slice" title={t('Nothing sold yet.', 'لم يُبع شيء بعد.')} />}</Card>
      </div>
      <Card title={t('Running now', 'جارية الآن')} end={<Chip tone="brand">{running.length}</Chip>}>
        {running.length ? <div className="table-wrap"><table><thead><tr><th>{t('Order', 'الطلب')}</th><th>{t('Who', 'لمن')}</th><th>{t('Where', 'أين')}</th><th>{t('State', 'الحالة')}</th><th className="end">{t('Minutes', 'الدقائق')}</th><th className="end">{t('Total', 'المجموع')}</th></tr></thead>
          <tbody>{running.map((o) => <tr key={o.id}><td className="num">#{o.number}</td><td className="label">{o.contact.name}</td><td>{whereTo(o, t)}</td><td><Chip tone={late.includes(o) ? 'bad' : o.status === 'READY' ? 'good' : 'plain'}>{say(orderTitle(o))}</Chip></td><td className="end num">{minutesSince(o.createdAt, now)}</td><td className="end"><Money minor={o.quote.totalMinor} /></td></tr>)}</tbody></table></div>
          : <Empty mascot title={t('All quiet. No orders are running.', 'كل شيء هادئ. لا طلبات جارية.')} />}
      </Card>
    </Page>
  )
}
