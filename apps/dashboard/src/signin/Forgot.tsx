'use client'
import { useState, type FormEvent } from 'react'
import { ApiError } from '@hbz/contracts/src/client'
import { usePick, useT } from '@/lib/store'
import { staffApi } from '@/lib/staff'
import { Button, Field } from '@/ui'
import { toast } from '@/ui/toast'
import { Door, NewPassword, useSend } from './SignIn'

/** A code by email, then a new password. The code of the authenticator app is still asked for afterwards. */
export function Forgot({ start, onBack }: { start: string; onBack: () => void }) {
  const t = useT(), say = usePick(), { busy, error, send } = useSend(), [email, setEmail] = useState(start), [sent, setSent] = useState(false), [code, setCode] = useState(''), [ticket, setTicket] = useState<string>()
  const to = () => ({ destination: email.trim(), purpose: 'PASSWORD_RESET' as const }), back = <Button wide onClick={onBack}>{t('Back to the sign-in', 'العودة إلى الدخول')}</Button>
  const ask = (e?: FormEvent) => { e?.preventDefault(); void send(async () => { await staffApi.post('/auth/verification-codes', { body: { channel: 'EMAIL', ...to() } }); setCode(''); setSent(true) }) }
  const confirm = (e: FormEvent) => { e.preventDefault(); void send(async () => { const r = await staffApi.post('/auth/verification-codes/confirm', { body: { ...to(), code: code.trim() } }); if (r.ticket) setTicket(r.ticket) }, (x) => { setCode(''); return x instanceof ApiError && (x.code === 'CODE_INVALID' || x.code === 'CODE_EXPIRED') ? ['This code is not right or too old.', 'هذا الرمز غير صحيح أو انتهت مدته.'] : undefined }) }
  if (ticket) return <NewPassword ticket={ticket} title={t('A new password', 'كلمة مرور جديدة')} onDone={() => { toast({ text: ['Your password is set. Now sign in with it.', 'تم حفظ كلمة المرور. سجّل الدخول بها الآن.'], tone: 'good' }); onBack() }} />
  if (sent) return (
    <Door title={t('Look in your email', 'تحقق من بريدك')} text={t('If we know this address, a code of six digits is on its way. It works for 10 minutes.', 'إن كنا نعرف هذا العنوان، فقد أرسلنا رمزًا من ستة أرقام. يصلح لمدة 10 دقائق.')}>
      <form onSubmit={confirm} className="stack">
        <Field label={t('Code', 'الرمز')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus autoComplete="one-time-code" inputMode="numeric" dir="ltr" required error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy || code.length !== 6}>{busy ? t('One moment', 'لحظة') : t('Continue', 'متابعة')}</Button>
      </form>
      <Button wide disabled={busy} onClick={() => ask()}>{t('Send a new code', 'أرسل رمزًا جديدًا')}</Button>{back}
    </Door>
  )
  return (
    <Door title={t('Forgot your password?', 'نسيت كلمة المرور؟')} text={t('We send you a code by email.', 'سنرسل لك رمزًا بالبريد الإلكتروني.')}>
      <form onSubmit={ask} className="stack">
        <Field label={t('Email', 'البريد الإلكتروني')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="username" dir="ltr" maxLength={254} required error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy}>{busy ? t('One moment', 'لحظة') : t('Send the code', 'أرسل الرمز')}</Button>
      </form>{back}
    </Door>
  )
}
