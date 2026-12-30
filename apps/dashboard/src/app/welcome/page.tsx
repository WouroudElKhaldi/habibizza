'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useT } from '@/lib/store'
import { Door, NewPassword } from '@/signin/SignIn'

/** From the letter to new staff: /welcome#<ticket>. What stands behind # never reaches a server by itself. */
export default function Welcome() {
  const t = useT()
  const [ticket, setTicket] = useState<string>(), [done, setDone] = useState(false)
  // Out of the address bar and the history at once: whoever has it can choose the password.
  useEffect(() => { const x = location.hash.slice(1); if (x) history.replaceState(null, '', location.pathname); setTicket((old) => old || x) }, [])
  if (done) return <Door title={t('Your password is set', 'تم حفظ كلمة المرور')} text={t('Now sign in with it.', 'سجّل الدخول بها الآن.')}><Link className="btn btn-primary btn-wide" href="/dashboard">{t('Sign in', 'دخول')}</Link></Door>
  if (ticket === '') return <Door title={t('This link is not complete', 'هذا الرابط غير كامل')} text={t('Open it again from the email.', 'افتحه مجددًا من البريد الإلكتروني.')}><Link className="btn btn-wide" href="/dashboard">{t('To the sign-in', 'إلى صفحة الدخول')}</Link></Door>
  return <NewPassword ticket={ticket ?? ''} title={t('Welcome, habibi', 'أهلًا حبيبي')} onDone={() => setDone(true)} />
}
