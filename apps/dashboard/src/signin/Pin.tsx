'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Text } from '@/lib/api'
import { usePick, useT } from '@/lib/store'
import { askWho, lock, staffApi, tabletApi } from '@/lib/staff'
import { lastTouch, mustLock, setTablet, setTouch } from '@/lib/tablet'
import { Avatar, Button, Dialog, Field, Icon, Skeleton } from '@/ui'
import { toast } from '@/ui/toast'
import { Door, useFirstField, useSend } from './SignIn'

type Person = Schemas['DevicePeople']['items'][number]
const removed = (e: unknown) => e instanceof ApiError && e.status === 401 && e.code !== 'INVALID_CREDENTIALS'

/** On a tablet of the restaurant: tap your name, type six digits. */
export function PinSignIn({ onEmail, onRemoved }: { onEmail: () => void; onRemoved: () => void }) {
  const t = useT(), say = usePick(), router = useRouter(), { busy, error, setError, send } = useSend()
  const [people, setPeople] = useState<Person[]>(), [who, setWho] = useState<Person>(), [pin, show] = useState(''), typed = useRef(''), [lost, setLost] = useState(false), [turn, setTurn] = useState(0)
  // Fast fingers are quicker than the screen, so the digits are counted beside it.
  const setPin = (v: string) => { typed.current = v; show(v) }
  useEffect(() => {
    let on = true
    tabletApi.get('/staff/auth/people').then((x) => { if (on) { setPeople(x.items); setLost(false) } }, (e: unknown) => { if (!on) return; if (removed(e)) { setTablet(null); onRemoved() } else setLost(true) })
    return () => { on = false }
  }, [turn]) // eslint-disable-line react-hooks/exhaustive-deps
  const press = (k: string) => {
    if (busy || !who || (typed.current.length === 6 && k !== 'back')) return
    const next = k === 'back' ? typed.current.slice(0, -1) : typed.current + k
    setError(undefined); setPin(next)
    if (next.length === 6 && k !== 'back') void send(async () => { await tabletApi.post('/staff/auth/pin', { body: { userId: who.id, pin: next } }); setTouch(Date.now()); /* To the own page, not to the one of the person before. */ router.replace('/dashboard'); await askWho() }, (e): Text | undefined => {
      setPin('')
      if (removed(e)) { setTablet(null); onRemoved() }
      return e instanceof ApiError && e.code === 'INVALID_CREDENTIALS' ? ['This PIN is not right.', 'هذا الرمز غير صحيح.'] : undefined
    })
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back') }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const email = <Button wide onClick={onEmail}>{t('Sign in with email', 'الدخول بالبريد الإلكتروني')}</Button>

  if (who) return (
    <Door title={who.fullName} text={t('Type your six digits.', 'اكتب أرقامك الستة.')}>
      <p className="pin-dots" role="status" aria-label={t(`${pin.length} of 6 digits`, `${pin.length} من 6 أرقام`)} dir="ltr">{Array.from({ length: 6 }, (_, i) => <i key={i} className={i < pin.length ? 'is-on' : undefined} />)}</p>
      {error && <p className="field-error" role="alert">{say(error)}</p>}
      <div className="keypad" dir="ltr">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'].map((k) => (k ? <button key={k} type="button" disabled={busy} aria-label={k === 'back' ? t('Delete one digit', 'حذف رقم') : k} onClick={() => press(k)}>{k === 'back' ? <Icon name="back" size="lg" /> : k}</button> : <span key="gap" />))}</div>
      <Button wide onClick={() => { setWho(undefined); setPin(''); setError(undefined) }}>{t('Somebody else', 'شخص آخر')}</Button>
    </Door>
  )
  return (
    <main className="welcome">
      <header><img className="welcome-mascot" src="/brand/mascot.png" alt="" /><div><h1>{t('Who is working?', 'من يعمل الآن؟')}</h1><p className="muted">{t('Tap your name, then type your PIN.', 'اضغط على اسمك ثم اكتب رمزك.')}</p></div></header>
      {lost ? <div className="stack" role="alert"><p>{t('No answer from the server.', 'لا جواب من الخادم.')}</p><Button icon="undo" onClick={() => setTurn((x) => x + 1)}>{t('Try again', 'حاول مجددًا')}</Button></div>
        : !people ? <Skeleton rows={3} />
        : people.length ? <div className="people">{people.map((p) => <button key={p.id} type="button" className="person" onClick={() => setWho(p)}><Avatar name={p.fullName} /><span><b>{p.fullName}</b></span></button>)}</div>
        : <p className="note">{t('Nobody here has a PIN yet. Sign in with your email once, tap your name at the top and choose one.', 'لا أحد هنا لديه رمز بعد. سجّل الدخول ببريدك مرة، ثم اضغط على اسمك في الأعلى واختر رمزًا.')}</p>}
      <div className="stack">{email}</div>
    </main>
  )
}

/** Choosing the own six digits. Only after a password: somebody at an open tablet must not be able to change them. */
export function MyPin({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), { busy, error, setError, send } = useSend(), [one, setOne] = useState(''), [two, setTwo] = useState('')
  useFirstField()
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (one !== two) return setError(['The two PINs are not the same.', 'الرمزان غير متطابقين.'])
    void send(async () => { await staffApi.put('/staff/me/pin', { body: { pin: one } }); toast({ text: ['Your PIN is saved.', 'تم حفظ رمزك.'], tone: 'good' }); onClose() }, (x) => (x instanceof ApiError && x.code === 'VALIDATION_FAILED' ? ['This PIN is too easy to guess. Do not use 123456 or six times the same digit.', 'هذا الرمز سهل التخمين. لا تستخدم 123456 أو الرقم نفسه ست مرات.'] : undefined))
  }
  const field = { type: 'password', inputMode: 'numeric', autoComplete: 'off', dir: 'ltr', maxLength: 6, required: true } as const
  return (
    <Dialog title={t('My PIN', 'رمزي')} sub={t('Six digits, for the tablets of the restaurant. A new PIN replaces the old one.', 'ستة أرقام لأجهزة المطعم اللوحية. الرمز الجديد يحل محل القديم.')} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label={t('PIN', 'الرمز')} {...field} value={one} onChange={(e) => setOne(digits(e.target.value))} />
        <Field label={t('Once more', 'مرة أخرى')} {...field} value={two} onChange={(e) => setTwo(digits(e.target.value))} error={error && say(error)} />
        <Button type="submit" tone="primary" wide disabled={busy || one.length !== 6 || two.length !== 6}>{busy ? t('One moment', 'لحظة') : t('Save PIN', 'حفظ الرمز')}</Button>
      </form>
    </Dialog>
  )
}

/** Somebody who came in with a PIN and walked away: after five minutes the names are back. */
export function useIdleLock(on: boolean, kitchen: boolean) {
  useEffect(() => {
    if (!on || lastTouch() === undefined) return
    const check = () => { if (mustLock(lastTouch(), Date.now(), kitchen)) lock(); else if (kitchen) setTouch(Date.now()) }
    let last = 0
    // The first touch after a long pause must lock, not count as being there.
    const touch = () => { if (Date.now() - last < 5_000) return; last = Date.now(); check(); if (!mustLock(lastTouch(), last, kitchen)) setTouch(last) }
    check()
    const timer = setInterval(check, 10_000)
    for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, touch, true)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); for (const e of ['pointerdown', 'keydown'] as const) removeEventListener(e, touch, true); document.removeEventListener('visibilitychange', check) }
  }, [on, kitchen])
}
