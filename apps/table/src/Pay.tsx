'use client'
import { useEffect, useState } from 'react'
import { toDataURL } from 'qrcode'
import type { Share } from '@hbz/fixtures'
import { Button, Notice, Sheet } from '@hbz/ui'
import { useMoney, useSeat, useWords } from './context'
import { HOLD } from './data'
import { memory } from './store'

/** The rest of a payment after the amount is reserved. The Whish page here is a stand-in: no real money, no login. */
export function Pay({ share, onHide, onDrop }: { share: Share; onHide: () => void; /** This guest gives the part up. */ onDrop: () => void }) {
  const { world, session, send } = useSeat()
  const { t } = useWords()
  const { main, second } = useMoney()
  const total = share.amountMinor + share.tipMinor
  const outcome = world.demo.payment
  // Remembered, so a reload in the middle cannot lead to paying twice.
  const [step, setStep] = useState<'ready' | 'working' | 'failed'>(memory.get('paying') === share.id ? 'working' : 'ready')
  const [qr, setQr] = useState('')
  // After ten minutes anybody may take these dishes (BR-45). A payment that has started keeps them.
  const [late, setLate] = useState(() => Date.now() - share.at >= HOLD)
  useEffect(() => { const timer = setTimeout(() => setLate(true), Math.max(0, share.at + HOLD - Date.now())); return () => clearTimeout(timer) }, [share.at])
  useEffect(() => {
    if (step !== 'working' || outcome === 'unknown') return
    const timer = setTimeout(() => {
      if (outcome === 'failed') { memory.drop('paying'); setStep('failed') }
      // Still remembered after this: when another window saves over it, the payment is sent again and the guest is not asked twice.
      else send({ type: 'share.paid', sessionId: session.id, shareId: share.id })
    }, outcome === 'slow' ? 8000 : 1600)
    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `send` is new on every render and must not restart the wait
  }, [step, outcome, session.id, share.id])
  useEffect(() => {
    if (share.method !== 'WHISH_QR') return
    let live = true
    void toDataURL(world.settings.whishQrText, { margin: 2, width: 480 /* lint-ok: pixels of the picture, not its size on screen */ }).then((u) => { if (live) setQr(u) })
    return () => { live = false }
  }, [share.method, world.settings.whishQrText])

  const drop = () => { onDrop(); memory.drop('paying'); send({ type: 'share.drop', sessionId: session.id, shareId: share.id }) }
  const start = () => { memory.set('paying', share.id); setStep('working') }
  const until = new Date(share.at + HOLD).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const amount = <div className="amount"><strong className="ui-num">{main(total)}</strong>{second(total) && <span className="approx">≈ <span className="ui-num">{second(total)}</span></span>}{share.tipMinor > 0 && <span>{t('Tip included:', 'تشمل الإكرامية:')} <span className="ui-num">{main(share.tipMinor)}</span></span>}</div>

  if (share.method !== 'WHISH') {
    const cash = share.method === 'CASH_AT_TABLE'
    return (
      <Sheet title={cash ? t('Cash to the waiter', 'نقدًا للنادل') : t('Our Whish QR code', 'رمز Whish الخاص بنا')} close={t('Close', 'إغلاق')} onClose={onHide} foot={<Button look="quiet" onClick={drop}>{t('Pay another way', 'ادفع بطريقة أخرى')}</Button>}>
        {amount}
        {cash ? <Notice icon="bell">{t('The waiter is coming. You can pay in dollars or pounds.', 'النادل في الطريق. يمكنك الدفع بالدولار أو بالليرة.')}</Notice> : <>
          {qr && <img className="qr" src={qr} alt={t('Whish QR code (demo)', 'رمز Whish (تجريبي)')} />}
          <Notice icon="phone">{t('Scan with another phone or show it to a friend. A waiter confirms when the money arrives.', 'امسح الرمز من هاتف آخر أو أرِه لصديق. يؤكد النادل عند وصول المبلغ.')}</Notice>
          <p className="hint">{t('Demo code. It cannot take money.', 'رمز تجريبي لا يستقبل المال.')}</p>
        </>}
      </Sheet>
    )
  }
  if (late && step !== 'working') return (
    <Sheet title={t('The ten minutes are over', 'انتهت الدقائق العشر')} close={t('Close', 'إغلاق')} onClose={drop} foot={<Button onClick={drop}>{t('Back to the bill', 'العودة إلى الفاتورة')}</Button>}>
      <Notice icon="clock" tone="warning">{t('This part is free for the others again. Look at the bill and choose once more what you pay.', 'أصبحت هذه الحصة متاحة للآخرين. راجع الفاتورة واختر من جديد ما تدفعه.')}</Notice>
    </Sheet>
  )
  return (
    <Sheet title={t('Whish payment (demo)', 'دفع Whish (تجريبي)')} close={t('Cancel payment', 'إلغاء الدفع')} onClose={drop} locked={step === 'working'}
      foot={step === 'working' ? undefined : <div className="stack"><Button busy={false} onClick={start}>{step === 'failed' ? t('Try again', 'حاول مرة أخرى') : t('Confirm payment', 'أكّد الدفع')}</Button>{step === 'failed' && <Button look="quiet" onClick={drop}>{t('Pay another way', 'ادفع بطريقة أخرى')}</Button>}</div>}>
      {amount}
      {step === 'ready' && <><p className="hint">{t(`This part is kept for you until ${until}.`, `هذه الحصة محجوزة لك حتى ${until}.`)}</p><Notice icon="phone">{t('This is a stand-in for the Whish page. No real money moves.', 'هذه صفحة بديلة عن Whish. لا يتم تحويل أي مال حقيقي.')}</Notice></>}
      {step === 'working' && <div className="working" role="status"><span className="ui-spinner" /><p>{outcome === 'unknown' || outcome === 'slow' ? t('We are checking your payment. Please do not pay again.', 'نتحقق من الدفع. لا تدفع مرة أخرى.') : t('Paying…', 'جارٍ الدفع…')}</p></div>}
      {step === 'failed' && <Notice icon="warn" tone="danger">{t('The payment did not go through. You were not charged.', 'لم تتم عملية الدفع ولم يُخصم أي مبلغ.')}</Notice>}
    </Sheet>
  )
}
