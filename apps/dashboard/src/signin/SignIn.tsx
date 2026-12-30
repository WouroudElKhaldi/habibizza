'use client'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Text } from '@/lib/api'
import { usePick, useT } from '@/lib/store'
import { askWho, signInError, staffApi } from '@/lib/staff'
import { Button, Field, Icon } from '@/ui'

/** One card in the middle of the page: signing in, and choosing the first password. */
export function Door({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return <main className="door"><img src="/brand/mascot.png" alt="" /><h1>{title}</h1>{text && <p className="muted">{text}</p>}{children}</main>
}
/** Sends once at a time, and keeps what went wrong until the next try. */
export function useSend() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<Text>()
  const send = async (work: () => Promise<void>, onFail?: (e: unknown) => Text | undefined) => {
    if (busy) return
    setBusy(true); setError(undefined)
    try { await work() } catch (e) { setError(onFail?.(e) ?? signInError(e)) } finally { setBusy(false) }
  }
  return { busy, error, setError, send }
}

export function SignIn() {
  const t = useT(), say = usePick(), { busy, error, send } = useSend()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<Schemas['MfaChallenge']>(), [recovery, setRecovery] = useState<string[]>(), [kept, setKept] = useState(false)
  const first = (e: FormEvent) => { e.preventDefault(); void send(async () => { setChallenge(await staffApi.post('/staff/auth/login', { body: { identifier: email.trim(), password } })); setPassword(''); setCode('') }) }
  const second = (e: FormEvent) => {
    e.preventDefault()
    if (!challenge) return
    const typed = code.trim().toLowerCase().replace(/\s/g, '')
    void send(async () => {
      if (!/^(\d{6}|[a-z2-7]{5}-[a-z2-7]{5})$/.test(typed)) throw new ApiError('CODE_INVALID', 422, 'Not a code')
      const { recoveryCodes } = await staffApi.post('/staff/auth/mfa', { body: { challengeId: challenge.challengeId, code: typed } })
      if (recoveryCodes?.length) setRecovery(recoveryCodes); else await askWho()
    }, (x) => { setCode(''); if (x instanceof ApiError && x.code === 'CODE_EXPIRED') setChallenge(undefined); return undefined })
  }

  if (recovery) return (
    <Door title={t('Keep these codes safe', 'احفظ هذه الرموز في مكان آمن')} text={t('If you lose your phone, each code lets you in once. We show them only now.', 'إن فقدت هاتفك، يدخلك كل رمز مرة واحدة. لا نعرضها إلا الآن.')}>
      <ul className="door-codes" dir="ltr">{recovery.map((c) => <li key={c}>{c}</li>)}</ul>
      <label className="door-check"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} /><span>{t('I wrote them down or printed them', 'كتبتها أو طبعتها')}</span></label>
      <Button onClick={() => print()} icon="print" wide>{t('Print', 'طباعة')}</Button>
      <Button tone="primary" wide disabled={!kept} onClick={() => void askWho()}>{t('Go to the dashboard', 'إلى لوحة التحكم')}</Button>
    </Door>
  )
  if (challenge) return (
    <Door title={challenge.enrolmentRequired ? t('Protect your account', 'احمِ حسابك') : t('Your code', 'رمزك')} text={challenge.enrolmentRequired ? t('Scan this with an authenticator app on your phone, then type the six digits it shows.', 'امسح هذا بتطبيق مصادقة على هاتفك، ثم اكتب الأرقام الستة التي يعرضها.') : t('Open the authenticator app on your phone and type the six digits.', 'افتح تطبيق المصادقة على هاتفك واكتب الأرقام الستة.')}>
      {challenge.otpauthUrl && <Secret url={challenge.otpauthUrl} />}
      <form onSubmit={second} className="stack">
        <Field label={t('Code', 'الرمز')} value={code} onChange={(e) => setCode(e.target.value)} autoFocus autoComplete="one-time-code" inputMode={challenge.enrolmentRequired ? 'numeric' : 'text'} dir="ltr" maxLength={11} required error={error && say(error)} {...(challenge.enrolmentRequired ? {} : { hint: t('No phone? A recovery code works too.', 'لا هاتف معك؟ رمز الاسترداد ينفع أيضًا.') })} />
        <Button type="submit" tone="primary" wide disabled={busy}>{busy ? t('One moment', 'لحظة') : t('Continue', 'متابعة')}</Button>
      </form>
      <Button wide onClick={() => setChallenge(undefined)}>{t('Back', 'رجوع')}</Button>
    </Door>
  )
  return (
    <Door title={t('Staff sign-in', 'دخول الموظفين')}>
      <form onSubmit={first} className="stack">
        <Field label={t('Email', 'البريد الإلكتروني')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" dir="ltr" maxLength={254} required />
        <Field label={t('Password', 'كلمة المرور')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" dir="ltr" maxLength={128} required error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy}>{busy ? t('One moment', 'لحظة') : t('Sign in', 'دخول')}</Button>
      </form>
      <p className="muted">{t('New here, or forgot the password? Ask the owner to send you a link.', 'جديد هنا أو نسيت كلمة المرور؟ اطلب من المالك أن يرسل لك رابطًا.')}</p>
    </Door>
  )
}

/** For the authenticator app. Drawn here, on this computer: the secret goes to nobody else. */
function Secret({ url }: { url: string }) {
  const t = useT(), [svg, setSvg] = useState(''), secret = new URL(url).searchParams.get('secret') ?? ''
  useEffect(() => { let on = true; void QRCode.toString(url, { type: 'svg', margin: 2 }).then((x) => { if (on) setSvg(x) }); return () => { on = false } }, [url])
  return <div className="door-secret">{svg && <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={t('Code for the authenticator app', 'رمز لتطبيق المصادقة')} />}<details><summary>{t('I cannot scan it', 'لا أستطيع مسحه')}</summary><p>{t('Type this key into the app:', 'اكتب هذا المفتاح في التطبيق:')}</p><code dir="ltr">{secret.replace(/(.{4})(?=.)/g, '$1 ')}</code></details></div>
}
export function NoServer() {
  const t = useT()
  return <Door title={t('No answer from the server', 'لا جواب من الخادم')} text={t('Check the connection, then try again.', 'تحقق من الاتصال ثم حاول مجددًا.')}><Button tone="primary" wide onClick={() => void askWho()}><Icon name="undo" />{t('Try again', 'حاول مجددًا')}</Button></Door>
}
