'use client'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '@hbz/contracts/src/client'
import { usePick, useT } from '@/lib/store'
import { staffApi } from '@/lib/staff'
import { Door, useSend } from '@/signin/SignIn'
import { Button, Field } from '@/ui'

/** From the letter to new staff: /welcome#<ticket>. What stands behind # never reaches a server by itself. */
export default function Welcome() {
  const t = useT(), say = usePick(), { busy, error, setError, send } = useSend()
  const [ticket, setTicket] = useState<string>(), [one, setOne] = useState(''), [two, setTwo] = useState(''), [done, setDone] = useState(false)
  // Out of the address bar and the history at once: whoever has it can choose the password.
  useEffect(() => { const x = location.hash.slice(1); if (x) history.replaceState(null, '', location.pathname); setTicket((old) => old || x) }, [])
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (one !== two) return setError(['The two passwords are not the same.', 'كلمتا المرور غير متطابقتين.'])
    void send(async () => { await staffApi.post('/auth/password-reset', { body: { ticket: ticket ?? '', newPassword: one } }); setDone(true) }, (x) => {
      if (!(x instanceof ApiError)) return undefined
      if (x.code === 'VALIDATION_FAILED') return ['This password is too easy to guess. Use at least 10 characters, for example a few words.', 'كلمة المرور سهلة التخمين. استخدم 10 أحرف على الأقل، مثل بضع كلمات.']
      if (x.code === 'CODE_INVALID' || x.code === 'CODE_EXPIRED') return ['This link was used already or is too old. Ask the owner for a new one.', 'استُخدم هذا الرابط من قبل أو انتهت مدته. اطلب رابطًا جديدًا من المالك.']
      return undefined
    })
  }
  if (done) return <Door title={t('Your password is set', 'تم حفظ كلمة المرور')} text={t('Now sign in with it.', 'سجّل الدخول بها الآن.')}><Link className="btn btn-primary btn-wide" href="/dashboard">{t('Sign in', 'دخول')}</Link></Door>
  if (ticket === '') return <Door title={t('This link is not complete', 'هذا الرابط غير كامل')} text={t('Open it again from the email.', 'افتحه مجددًا من البريد الإلكتروني.')}><Link className="btn btn-wide" href="/dashboard">{t('To the sign-in', 'إلى صفحة الدخول')}</Link></Door>
  return (
    <Door title={t('Welcome, habibi', 'أهلًا حبيبي')} text={t('Choose a password that only you know.', 'اختر كلمة مرور لا يعرفها غيرك.')}>
      <form onSubmit={go} className="stack">
        <Field label={t('New password', 'كلمة المرور الجديدة')} type="password" value={one} onChange={(e) => setOne(e.target.value)} autoComplete="new-password" dir="ltr" minLength={10} maxLength={128} required hint={t('At least 10 characters. A few words are good.', '10 أحرف على الأقل. بضع كلمات تكفي.')} />
        <Field label={t('Once more', 'مرة أخرى')} type="password" value={two} onChange={(e) => setTwo(e.target.value)} autoComplete="new-password" dir="ltr" maxLength={128} required error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy || !ticket}>{busy ? t('One moment', 'لحظة') : t('Save password', 'حفظ كلمة المرور')}</Button>
      </form>
    </Door>
  )
}
