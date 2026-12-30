'use client'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Text } from '@/lib/api'
import { usePick, useT } from '@/lib/store'
import { exampleAllowed } from '@/lib/example'
import { askWho, signInError, staffApi } from '@/lib/staff'
import { setTouch, tabletToken } from '@/lib/tablet'
import { Button, Field, Icon } from '@/ui'
import { Forgot } from './Forgot'
import { PinSignIn } from './Pin'

/** One card in the middle of the page: signing in, and choosing the first password. */
export function Door({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return <main className="door"><img src="/brand/mascot.png" alt="" /><h1>{title}</h1>{text && <p className="muted">{text}</p>}{children}</main>
}
/** A dialog opens on its close button. A small form in it starts in its first field. */
export function useFirstField() { useEffect(() => { document.querySelector<HTMLInputElement>('dialog[open] input')?.focus() }, []) }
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
  const [way, setWay] = useState<'pin' | 'email'>(() => (tabletToken() ? 'pin' : 'email'))
  return way === 'pin' ? <PinSignIn onEmail={() => setWay('email')} onRemoved={() => setWay('email')} /> : <EmailSignIn {...(tabletToken() ? { onPin: () => setWay('pin') } : {})} />
}
function EmailSignIn({ onPin }: { onPin?: () => void }) {
  const t = useT(), say = usePick(), { busy, error, send } = useSend()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<Schemas['MfaChallenge']>(), [recovery, setRecovery] = useState<string[]>(), [kept, setKept] = useState(false), [forgot, setForgot] = useState(false)
  const enter = async () => { setTouch(null); await askWho() }
  const first = (e: FormEvent) => { e.preventDefault(); void send(async () => { setChallenge(await staffApi.post('/staff/auth/login', { body: { identifier: email.trim(), password } })); setPassword(''); setCode('') }) }
  const second = (e: FormEvent) => {
    e.preventDefault()
    if (!challenge) return
    const typed = code.trim().toLowerCase().replace(/\s/g, '')
    void send(async () => {
      if (!/^(\d{6}|[a-z2-7]{5}-[a-z2-7]{5})$/.test(typed)) throw new ApiError('CODE_INVALID', 422, 'Not a code')
      const { recoveryCodes } = await staffApi.post('/staff/auth/mfa', { body: { challengeId: challenge.challengeId, code: typed } })
      if (recoveryCodes?.length) setRecovery(recoveryCodes); else await enter()
    }, (x) => { setCode(''); if (x instanceof ApiError && x.code === 'CODE_EXPIRED') setChallenge(undefined); return undefined })
  }

  if (forgot) return <Forgot start={email} onBack={() => setForgot(false)} />
  if (recovery) return (
    <Door title={t('Keep these codes safe', 'احفظ هذه الرموز في مكان آمن')} text={t('If you lose your phone, each code lets you in once. We show them only now.', 'إن فقدت هاتفك، يدخلك كل رمز مرة واحدة. لا نعرضها إلا الآن.')}>
      <ul className="door-codes" dir="ltr">{recovery.map((c) => <li key={c}>{c}</li>)}</ul>
      <label className="door-check"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} /><span>{t('I wrote them down or printed them', 'كتبتها أو طبعتها')}</span></label>
      <Button onClick={() => print()} icon="print" wide>{t('Print', 'طباعة')}</Button>
      <Button tone="primary" wide disabled={!kept} onClick={() => void enter()}>{t('Go to the dashboard', 'إلى لوحة التحكم')}</Button>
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
      <Button wide onClick={() => setForgot(true)}>{t('I forgot my password', 'نسيت كلمة المرور')}</Button>
      {onPin && <Button wide onClick={onPin}>{t('Use my PIN', 'استخدم رمزي')}</Button>}
      <p className="muted">{t('New here? Ask the owner to send you a link.', 'جديد هنا؟ اطلب من المالك أن يرسل لك رابطًا.')}</p>
      {/* A new page load: the example is another restaurant, not another page. */}
      {exampleAllowed() && <a className="door-example" href="/dashboard/demo">{t('Look at the example restaurant', 'شاهد المطعم التجريبي')}</a>}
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

/** Choosing a password with a ticket: from the letter to new staff, or after the code for a forgotten one. */
export function NewPassword({ ticket, title, onDone }: { ticket: string; title: string; onDone: () => void }) {
  const t = useT(), say = usePick(), { busy, error, setError, send } = useSend(), [one, setOne] = useState(''), [two, setTwo] = useState('')
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (one !== two) return setError(['The two passwords are not the same.', 'كلمتا المرور غير متطابقتين.'])
    void send(async () => { await staffApi.post('/auth/password-reset', { body: { ticket, newPassword: one } }); onDone() }, (x) => {
      if (!(x instanceof ApiError)) return undefined
      if (x.code === 'VALIDATION_FAILED') return ['This password is too easy to guess. Use at least 10 characters, for example a few words.', 'كلمة المرور سهلة التخمين. استخدم 10 أحرف على الأقل، مثل بضع كلمات.']
      if (x.code === 'CODE_INVALID' || x.code === 'CODE_EXPIRED') return ['This was used already or is too old. Ask for a new one.', 'استُخدم هذا من قبل أو انتهت مدته. اطلب واحدًا جديدًا.']
      return undefined
    })
  }
  return (
    <Door title={title} text={t('Choose a password that only you know.', 'اختر كلمة مرور لا يعرفها غيرك.')}>
      <form onSubmit={go} className="stack">
        <Field label={t('New password', 'كلمة المرور الجديدة')} type="password" value={one} onChange={(e) => setOne(e.target.value)} autoComplete="new-password" dir="ltr" minLength={10} maxLength={128} required hint={t('At least 10 characters. A few words are good.', '10 أحرف على الأقل. بضع كلمات خيار جيد.')} />
        <Field label={t('Once more', 'مرة أخرى')} type="password" value={two} onChange={(e) => setTwo(e.target.value)} autoComplete="new-password" dir="ltr" maxLength={128} required error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy || !ticket}>{busy ? t('One moment', 'لحظة') : t('Save password', 'حفظ كلمة المرور')}</Button>
      </form>
    </Door>
  )
}
