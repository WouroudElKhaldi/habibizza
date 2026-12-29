'use client'
import { branchName, type Session, type World } from '@hbz/fixtures'
import { formatMoney } from '@hbz/shared'
import { Button } from '@hbz/ui'
import { useWords } from './context'
import { sessionBill } from './data'

export function Receipt({ world, session, guestId, onAgain }: { world: World; session: Session; guestId: string; onAgain: () => void }) {
  const { lang, t, tx } = useWords()
  const bill = sessionBill(world, session.id)
  const main = (n: number) => formatMoney(n, world.settings.currency, lang)
  const table = world.tables.find((x) => x.id === session.tableId)
  const where = [world.branches.length > 1 ? tx(branchName(world)) : '', lang === 'ar' ? world.settings.addressAr : world.settings.addressEn, world.settings.contactPhone]
  const mine = session.shares.filter((s) => s.guestId === guestId && s.status === 'PAID')
  return (
    <main className="closed">
      <h1>{t('This table is closed. Thank you!', 'أُغلقت الطاولة. شكرًا لكم!')}</h1>
      <article className="ticket" aria-label={t('Receipt', 'الإيصال')}>
        <img src="/brand/logo.png" alt="Habibizza" />
        {where.filter(Boolean).map((x, i) => <p key={i}>{x === world.settings.contactPhone ? <span className="ui-num" dir="ltr">{x}</span> : x}</p>)}
        <p>{t('Table', 'طاولة')} {table?.number} · <span className="ui-num">{new Date(session.closedAt ?? session.openedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
        <dl>{bill.items.map((i) => <div key={i.lineId}><dt>{tx(i.name)} <small>{i.guestName}</small></dt><dd className="ui-num">{main(i.dueMinor)}</dd></div>)}</dl>
        <dl>
          <div className="sum"><dt>{t('Total', 'المجموع')}</dt><dd className="ui-num">{main(bill.dueMinor)}</dd></div>
          {bill.totals.taxIncludedMinor > 0 && <div><dt>{t('Tax included', 'الضريبة مشمولة')}</dt><dd className="ui-num">{main(bill.totals.taxIncludedMinor)}</dd></div>}
          <div><dt>{t('Paid', 'مدفوع')}</dt><dd className="ui-num">{main(bill.paidMinor)}</dd></div>
          {mine.map((s) => <div key={s.id} className="sum"><dt>{t('You paid', 'دفعت أنت')}{s.tipMinor > 0 && <small> {t('with tip', 'مع الإكرامية')}</small>}</dt><dd className="ui-num">{main(s.amountMinor + s.tipMinor)}</dd></div>)}
        </dl>
        <p>{t('Demo receipt, not a real bill.', 'إيصال تجريبي وليس فاتورة حقيقية.')}</p>
        <p>{t('Made with love, habibi.', 'صُنعت بحب، حبيبي.')}</p>
      </article>
      <Button look="dark" onClick={onAgain}>{t('Open the table again', 'افتح الطاولة من جديد')}</Button>
    </main>
  )
}
