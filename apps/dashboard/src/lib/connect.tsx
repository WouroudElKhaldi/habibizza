'use client'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '@hbz/contracts/src/client'
import type { Text, World } from './api'
import { errorText } from './errors'
import { fromServer } from './server'
import { askWho, signInError, useStaff } from './staff'
import { OfficeContext, useAskedBranch, useT, useWorld, type Send } from './store'
import { Button, Empty, Skeleton } from '@/ui'
import { toast } from '@/ui/toast'

/**
 * A staff page that reads from the server. `load` gives the part of the World this page shows, `change` carries out its actions.
 * The page itself stays as it is: it asks `useWorld()` and `useSend()`. Without the server it shows the pretend restaurant.
 */
export type Source = { load: (w: World, signal: AbortSignal) => Promise<Partial<World>>; change: (...a: Parameters<Send>) => Promise<void>; /** A long list: takes one more part with the next load. Nothing when all of it is here. */ more?: () => (() => void) | undefined; /** Live updates, after the first load. Gives back how to stop. */ listen?: (again: () => void) => () => void }

export function refusal(e: unknown): Text {
  if (e instanceof ApiError && e.details?.['reason'] === 'SIGN_IN_AGAIN') return ['For this you must sign in again with your password.', 'لهذا عليك تسجيل الدخول مجددًا بكلمة المرور.']
  const rules = e instanceof ApiError && Array.isArray(e.details?.['fields']) ? (e.details['fields'] as { rule: string }[]).map((f) => f.rule) : []
  if (rules.includes('rateOfToday')) return ['Nobody has confirmed the dollar rate today. A manager does it under Settings, then you can take cash.', 'لم يؤكد أحد سعر الدولار اليوم. يؤكده المدير من الإعدادات، ثم يمكنك استلام النقد.']
  const taken = e instanceof ApiError && Array.isArray(e.details?.['fields']) ? (e.details['fields'] as { field: string; rule: string }[]).find((f) => f.rule === 'taken') : undefined
  if (taken?.field === 'email') return ['Somebody here already has this email.', 'هذا البريد الإلكتروني مستخدم لشخص آخر هنا.']
  if (taken?.field === 'codes') return ['Another promotion has this code.', 'هذا الرمز مستخدم في عرض آخر.']
  const known = e instanceof ApiError ? (errorText as Partial<Record<string, Text>>)[e.code] : undefined
  return known ?? signInError(e)
}

export function Connected({ make, children }: { make: () => Source; children: ReactNode }) {
  return fromServer ? <Live make={make}>{children}</Live> : children
}
function Live({ make, children }: { make: () => Source; children: ReactNode }) {
  const t = useT(), base = useWorld(), asked = useAskedBranch(), { me } = useStaff(), [source] = useState(make), [part, setPart] = useState<Partial<World>>(), [failed, setFailed] = useState<Text>()
  const now = useRef(base), turn = useRef(0), newest = useRef<Promise<void>>(undefined)
  useEffect(() => { now.current = base }, [base])
  /** Done when an answer from now on or later is on the screen: a live update may overtake this question. */
  const read = useCallback((signal?: AbortSignal): Promise<void> => {
    const mine = ++turn.current, ask = async () => {
      try { const got = await source.load(now.current, signal ?? new AbortController().signal); if (mine === turn.current) { setPart(got); setFailed(undefined); return } }
      catch (e) { if (signal?.aborted) return; if (mine === turn.current) { if (e instanceof ApiError && e.status === 401) void askWho(); setFailed(refusal(e)); return } }
      await newest.current
    }
    return (newest.current = ask())
  }, [source])
  // The person or the branch changed: another answer. And once a minute, for what others changed.
  useEffect(() => {
    const off = new AbortController(), timer = setInterval(() => { if (document.visibilityState === 'visible') void read(off.signal) }, 60_000)
    let stop: (() => void) | undefined, soon: ReturnType<typeof setTimeout> | undefined
    // Several events at once are one question, and on a busy evening there is a second between two.
    let last = 0
    const again = () => { clearTimeout(soon); soon = setTimeout(() => { last = Date.now(); void read(off.signal) }, Math.max(120, last + 1_000 - Date.now())) }
    void read(off.signal).then(() => { if (!off.signal.aborted) stop = source.listen?.(again) })
    return () => { off.abort(); clearInterval(timer); clearTimeout(soon); stop?.() }
  }, [read, source, me?.id, base.branch, asked])
  const send = useCallback<Send>(async (a, done, undo) => {
    try { await source.change(a) } catch (e) {
      if (e instanceof ApiError && e.status === 401) void askWho()
      toast({ text: refusal(e), tone: 'bad' })
      // It may have been done all the same, or somebody else was quicker: show what is true now.
      void read()
      return false
    }
    await read()
    if (done) toast({ text: done, tone: 'good', ...(undo ? { undo } : {}) })
    return true
  }, [source, read])
  const next = part && source.more?.(), more = next ? () => { next(); return read() } : undefined
  const world = useMemo(() => (part ? { ...base, ...part } : undefined), [base, part])
  if (!world) return failed ? <Empty icon="alert" title={t(...failed)}><Button tone="dark" onClick={() => void read()}>{t('Try again', 'حاول مجددًا')}</Button></Empty> : <Skeleton rows={8} />
  return <OfficeContext world={world} send={send} more={more}>{failed && <p className="offline-bar" role="status">{t('No answer from the server. You see the last list we received.', 'لا جواب من الخادم. ترى آخر قائمة وصلتنا.')}</p>}{children}</OfficeContext>
}
