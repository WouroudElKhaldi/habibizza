'use client'
import { branchName, type Session, type World } from '@hbz/fixtures'
import { formatMoney } from '@hbz/shared'
import { Button, HalalMark } from '@hbz/ui'
import { useWords } from './context'
import { sessionBill } from './data'
import { inPrices, methodName } from './words'

/** The same bill that was paid, on paper. Nothing is added up here. */
export function Receipt({ world, session, guestId, onAgain }: { world: World; session: Session; guestId: string; onAgain: () => void }) {
  const { lang, t, tx } = useWords()
  const bill = sessionBill(world, session.id), extras = inPrices(bill, t)
  const main = (n: number) => <span className="ui-num">{formatMoney(n, world.settings.currency, lang)}</span>
  const table = world.tables.find((x) => x.id === session.tableId)
  const where = [world.branches.length > 1 ? tx(branchName(world)) : '', lang === 'ar' ? world.settings.addressAr : world.settings.addressEn, world.settings.contactPhone]
  const paid = session.shares.filter((s) => s.status === 'PAID').sort((a, b) => a.at - b.at)
  return (
    <main className="closed">
      <h1>{t('This table is closed. Thank you!', 'أُغلقت الطاولة. شكرًا لكم!')}</h1>
      <article className="ticket" aria-label={t('Receipt', 'الإيصال')}>
        <img src="/brand/logo.png" alt="Habibizza" />
        {where.filter(Boolean).map((x, i) => <p key={i}>{x === world.settings.contactPhone ? <span className="ui-num" dir="ltr">{x}</span> : x}</p>)}
        <p>{t('Table', 'طاولة')} {table?.number} · <span className="ui-num">{new Date(session.closedAt ?? session.openedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
        <dl>{bill.items.map((i) => <div key={i.lineId}><dt>{i.qty > 1 && <><span className="ui-num">{i.qty} ×</span>{' '}</>}{tx(i.name)}<small>{[tx(i.variantName), i.guestName].filter(Boolean).join(' · ')}</small>{i.halal.status !== 'HALAL' && <HalalMark halal={i.halal} lang={lang} />}</dt><dd>{main(i.dueMinor)}</dd></div>)}</dl>
        <dl>
          <div className="sum"><dt>{t('Total', 'المجموع')}</dt><dd>{main(bill.dueMinor)}</dd></div>
          {extras.length > 0 && <div><dt>{t('Already in this total:', 'محسوب ضمن المجموع:')}</dt></div>}
          {extras.map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{main(n)}</dd></div>)}
        </dl>
        <dl>
          {paid.map((s) => { const back = world.payments.filter((p) => p.shareId === s.id).reduce((n, p) => n + p.refundedMinor, 0); return (
            <div key={s.id} className={s.guestId === guestId ? 'sum' : ''}>
              <dt>{s.guestId === guestId ? t('You paid', 'دفعت أنت') : t(`${s.label} paid`, `دفع ${s.label}`)}<small>{tx(methodName[s.method])}</small>{s.tipMinor > 0 && <small>{t('with a tip of', 'مع إكرامية')} {main(s.tipMinor)}</small>}{back > 0 && <small>{t('given back', 'أُعيد')} {main(back)}</small>}</dt>
              <dd>{main(s.amountMinor + s.tipMinor)}</dd>
            </div>) })}
          {bill.remainingMinor > 0 && <div><dt>{t('Not paid', 'غير مدفوع')}</dt><dd>{main(bill.remainingMinor)}</dd></div>}
        </dl>
        <p>{t('Demo receipt, not a real bill.', 'إيصال تجريبي وليس فاتورة حقيقية.')}</p>
        <p>{t('Made with love, habibi.', 'صُنعت بحب، حبيبي.')}</p>
      </article>
      <Button onClick={() => print()}>{t('Print or save the receipt', 'اطبع الإيصال أو احفظه')}</Button>
      <Button look="quiet" onClick={onAgain}>{t('Open the table again', 'افتح الطاولة من جديد')}</Button>
    </main>
  )
}
