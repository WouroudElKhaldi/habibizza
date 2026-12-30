'use client'
import { useEffect, useState } from 'react'
import { splitEqually } from '@hbz/shared'
import { newId, type BillItem, type Method, type ShareMode } from '@hbz/fixtures'
import { Avatar, Button, Empty, HalalMark, Icon, Meter, Notice, Pill, Segmented, Stepper, TextField } from '@hbz/ui'
import { useMoney, useSeat, useWords } from './context'
import { sessionBill, withoutOldShares } from './data'
import { errorText } from './errors'
import { inPrices, methodName } from './words'

export function Bill({ onMenu }: { onMenu: () => void }) {
  const seat = useSeat(), { me, send, say } = seat
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer) }, [])
  const world = withoutOldShares(seat.world, seat.session.id, now), session = world.sessions[seat.session.id] ?? seat.session
  const { lang, t, tx } = useWords()
  const { main, second } = useMoney()
  const [mode, setMode] = useState<ShareMode>('BY_ITEM')
  const [chosen, setChosen] = useState<Record<string, string[]> | null>(null)
  const [people, setPeople] = useState(Math.max(2, session.guests.length))
  const [typed, setTyped] = useState('')
  const [tip, setTip] = useState<'0' | '5' | '10'>('0')
  const [method, setMethod] = useState<Method>('WHISH')
  const bill = sessionBill(world, session.id)
  const tax = world.settings

  if (!bill.items.length) return <section className="page"><h1>{t('The bill', 'الفاتورة')}</h1><Empty title={t('No bill yet', 'لا فاتورة بعد')} text={t('It fills up when the first round is confirmed.', 'تظهر عند تأكيد الجولة الأولى.')} action={<Button onClick={onMenu}>{t('See the menu', 'افتح القائمة')}</Button>} /></section>

  const left = (i: BillItem) => Math.max(0, i.dueMinor - i.coveredMinor)
  // Value: the other people this dish is split with. Empty means "all of it is mine".
  const picks = chosen ?? Object.fromEntries(bill.items.filter((i) => i.guestId === me.id && left(i) > 0).map((i) => [i.lineId, []]))
  const part = (i: BillItem) => { const w = picks[i.lineId]; return w ? (w.length ? Math.min(splitEqually(i.dueMinor, w.length + 1)[session.shares.filter((s) => s.items.some((x) => x.lineId === i.lineId)).length] ?? left(i), left(i)) : left(i)) : 0 }
  const items = bill.items.filter((i) => picks[i.lineId] && left(i) > 0)
  const equalPart = () => { const taken = session.shares.filter((s) => s.mode === 'EQUAL').length; return taken >= people - 1 ? bill.openMinor : Math.min(bill.openMinor, splitEqually(bill.dueMinor, people)[taken] ?? bill.openMinor) }
  const amountTyped = Math.round(Number(typed || 0) * 100)
  const amount = mode === 'FULL' ? bill.openMinor : mode === 'BY_ITEM' ? items.reduce((s, i) => s + part(i), 0) : mode === 'EQUAL' ? equalPart() : amountTyped
  const tipMinor = Math.round((amount * Number(tip)) / 100)
  const tooMuch = mode === 'AMOUNT' && amountTyped > bill.openMinor
  const done = bill.openMinor === 0
  // Starting another payment would throw the first one away. The button above the page opens it again.
  const waiting = seat.session.shares.some((s) => s.guestId === me.id && s.status === 'LOCKED')
  const flip = (i: BillItem) => { const { [i.lineId]: had, ...rest } = picks; setChosen(had ? rest : { ...picks, [i.lineId]: [] }) }
  const splitWith = (i: BillItem, id: string) => { const had = picks[i.lineId] ?? []; setChosen({ ...picks, [i.lineId]: had.includes(id) ? had.filter((x) => x !== id) : [...had, id] }) }

  const pay = () => {
    const shareId = newId()
    const r = send({
      type: 'share.make', sessionId: session.id, guestId: me.id, shareId, mode, method, tipMinor,
      ...(mode === 'BY_ITEM' ? { items: items.map((i) => ({ lineId: i.lineId, splitWith: (picks[i.lineId]?.length ?? 0) + 1 })) } : mode === 'EQUAL' ? { people } : mode === 'AMOUNT' ? { amountMinor: amountTyped } : {}),
    }, ['ITEM_ALREADY_CLAIMED'])
    if (!r.ok) {
      if (r.code !== 'ITEM_ALREADY_CLAIMED') return
      const other = session.shares.find((s) => s.guestId !== me.id && s.items.some((x) => picks[x.lineId])), name = other && (session.guests.find((g) => g.id === other.guestId)?.name ?? other.label)
      say(name ? t(`${name} is paying for this one.`, `${name} يدفع ثمن هذا الطبق.`) : tx(errorText(r.code)))
      return
    }
    setChosen(null); setTyped('')
    if (method !== 'WHISH') send({ type: 'call.add', sessionId: session.id, guestId: me.id, kind: method === 'CASH_AT_TABLE' ? 'CASH' : 'BILL', shareId })
  }

  return (
    <section className="page" aria-labelledby="bill">
      <h1 id="bill">{t('The bill', 'الفاتورة')}</h1>
      <div className="total" aria-live="polite">
        <dl><dt>{t('Left to pay', 'المتبقي')}</dt><dd className="ui-num">{main(bill.remainingMinor)}</dd></dl>
        {second(bill.remainingMinor) && <p><span className="approx">≈ <span className="ui-num">{second(bill.remainingMinor)}</span></span></p>}
        <Meter label={t(`${main(bill.paidMinor)} of ${main(bill.dueMinor)} paid`, `دُفع ${main(bill.paidMinor)} من ${main(bill.dueMinor)}`)} parts={[{ value: bill.paidMinor / bill.dueMinor, tone: 'paid' }, { value: bill.reservedMinor / bill.dueMinor, tone: 'held' }]} />
        <p><span>{t('Paid', 'مدفوع')} <span className="ui-num">{main(bill.paidMinor)}</span></span>{bill.reservedMinor > 0 && <span>{t('Being paid', 'قيد الدفع')} <span className="ui-num">{main(bill.reservedMinor)}</span></span>}<span>{t('Total', 'المجموع')} <span className="ui-num">{main(bill.dueMinor)}</span></span></p>
      </div>
      {session.shares.length > 0 && <ul className="shares">{session.shares.map((s) => { const g = session.guests.find((x) => x.id === s.guestId); return <li key={s.id}>{g && <Avatar small name={g.name} color={g.color} />}<span>{g?.name ?? s.label}</span><b>{s.status === 'PAID' ? <><Icon name="check" size="sm" />{t('Paid', 'مدفوع')}</> : t('Paying now', 'يدفع الآن')}</b><span className="ui-num">{main(s.amountMinor)}</span></li> })}</ul>}

      {waiting ? <Notice icon="clock">{t('Your payment has started. Finish it or choose another way there first.', 'بدأت دفعتك. أكملها أو اختر طريقة أخرى منها أولًا.')}</Notice> : done ? <Notice icon="check" tone={bill.reservedMinor ? 'info' : 'success'}>{bill.reservedMinor ? t('Everything is covered. Waiting for the last payment.', 'المبلغ كله قيد الدفع. بانتظار آخر دفعة.') : t('All paid. Thank you, habibi! The waiter will close the table.', 'دُفع كل شيء. شكرًا حبيبي! سيغلق النادل الطاولة.')}</Notice> : <>
        <h2>{t('How do you want to pay?', 'كيف تريد أن تدفع؟')}</h2>
        <div className="modes"><Segmented<ShareMode> label={t('What to pay', 'ماذا تدفع')} value={mode} onChange={setMode} options={[{ key: 'BY_ITEM', text: t('Only mine', 'حصتي فقط') }, { key: 'FULL', text: t('I pay for all', 'أدفع عن الجميع') }, { key: 'EQUAL', text: t('Equal parts', 'بالتساوي') }, { key: 'AMOUNT', text: t('An amount', 'مبلغ محدد') }]} /></div>
        {mode === 'BY_ITEM' && <>
          <p className="hint">{t('Tap a dish to add it to your part. Then choose who shares it.', 'اضغط على طبق لإضافته إلى حصتك، ثم اختر من يشاركك فيه.')}</p>
          <ul className="bill-items">{bill.items.map((i) => {
            const on = !!picks[i.lineId] && left(i) > 0
            return (
              <li key={i.lineId} className={on ? 'on' : ''}>
                <button type="button" aria-pressed={on} disabled={left(i) === 0} onClick={() => flip(i)}>
                  <i>{on && <Icon name="check" size="sm" />}</i>
                  <span><b>{i.qty > 1 && <><span className="ui-num">{i.qty} ×</span>{' '}</>}{tx(i.name)}</b><small>{[tx(i.variantName), i.guestId === me.id ? t('yours', 'لك') : i.guestName].filter(Boolean).join(' · ')}</small>{i.halal.status !== 'HALAL' && <HalalMark halal={i.halal} lang={lang} />}</span>
                  <span className="ui-num">{left(i) === 0 ? (i.paidMinor >= i.dueMinor ? t('Paid', 'مدفوع') : t('Being paid', 'قيد الدفع')) : main(on ? part(i) : left(i))}</span>
                </button>
                {on && session.guests.length > 1 && <div className="split" role="group" aria-label={t('Split with', 'تقاسم مع')}><span>{t('Split with', 'تقاسم مع')}</span>{session.guests.filter((g) => g.id !== me.id).map((g) => <Pill key={g.id} on={!!picks[i.lineId]?.includes(g.id)} onClick={() => splitWith(i, g.id)}><Avatar small name={g.name} color={g.color} />{g.name}</Pill>)}</div>}
              </li>
            )
          })}</ul>
        </>}
        {mode === 'EQUAL' && <div className="row"><span>{t('How many people?', 'كم شخصًا؟')}</span><Stepper min={2} value={people} onChange={setPeople} less={t('One less', 'أقل')} more={t('One more', 'أكثر')} /></div>}
        {mode === 'AMOUNT' && <TextField label={t(`Amount in ${tax.currency}`, `المبلغ (${tax.currency})`)} dir="ltr" inputMode="decimal" value={typed} onChange={(e) => { const v = e.target.value.replace(',', '.'); if (/^\d*\.?\d{0,2}$/.test(v)) setTyped(v) }} error={tooMuch ? t(`Only ${main(bill.openMinor)} is left.`, `المتبقي ${main(bill.openMinor)} فقط.`) : undefined} />}
        <h3>{t('Tip for the team', 'إكرامية للفريق')}</h3>
        <Segmented label={t('Tip', 'إكرامية')} value={tip} onChange={setTip} options={[{ key: '0', text: t('None', 'بدون') }, { key: '5', text: '5%' }, { key: '10', text: '10%' }]} />
        <h3>{t('Pay with', 'الدفع عبر')}</h3>
        <div className="methods" role="group" aria-label={t('Pay with', 'الدفع عبر')}>
          {([['WHISH', 'phone'], ...(tax.whishQr ? [['WHISH_QR', 'phone']] : []), ['CASH_AT_TABLE', 'cash']] as [Method, 'phone' | 'cash'][]).map(([k, icon]) => <button type="button" key={k} aria-pressed={method === k} onClick={() => setMethod(k)}><Icon name={icon} />{tx(methodName[k])}<i>{method === k && <Icon name="check" size="sm" />}</i></button>)}
        </div>
        <Button price={main(amount + tipMinor)} disabled={amount <= 0 || tooMuch} onClick={pay}>{method === 'CASH_AT_TABLE' ? t('Call the waiter', 'نادِ النادل') : t('Pay', 'ادفع')}</Button>
        {second(amount + tipMinor) && <p className="hint"><span className="approx">≈ <span className="ui-num">{second(amount + tipMinor)}</span></span></p>}
        {inPrices(bill, t).length > 0 && <p className="hint extras">{inPrices(bill, t).map(([name, n]) => <span key={name}>{name} <span className="ui-num">{main(n)}</span></span>)}</p>}
      </>}
    </section>
  )
}
