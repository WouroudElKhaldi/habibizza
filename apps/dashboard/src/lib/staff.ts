import { useSyncExternalStore } from 'react'
import type { Schemas } from '@hbz/contracts'
import { ApiError, createClient } from '@hbz/contracts/src/client'
import type { Text } from './api'
import { fromServer } from './server'
import { setTouch, tabletToken } from './tablet'

/** Who is signed in on this computer. The cookie is out of reach of this code; only the server can say whose it is. */
export type StaffState = { me: Schemas['StaffMe'] | null; /** Not known yet. */ asking: boolean; failed: boolean }
let state: StaffState = { me: null, asking: true, failed: false }
const listeners = new Set<() => void>(), before: StaffState = state
const set = (s: StaffState) => { state = s; listeners.forEach((f) => f()) }

const base = process.env.NEXT_PUBLIC_API_URL ?? '/v1'
let csrf: string | undefined
export const staffApi = createClient({ base, cookies: true, headers: (): Record<string, string> => (csrf ? { 'X-CSRF-Token': csrf } : {}) })
/** Only for signing in with a PIN: here the tablet says which one it is. */
export const tabletApi = createClient({ base, cookies: true, headers: (): Record<string, string> => ({ 'X-Device-Token': tabletToken() ?? '' }) })
export async function askWho() {
  try { const { me } = await staffApi.get('/staff/auth/session'); csrf = me?.csrfToken; set({ me, asking: false, failed: false }) }
  catch (e) { const out = e instanceof ApiError && e.status === 401; set({ me: out ? null : state.me, asking: false, failed: !out }) }
}
export async function signOut() {
  await staffApi.post('/staff/auth/logout')
  setTouch(null)
  set({ me: null, asking: false, failed: false })
}
/** Closes the screen at once, also without the server. If it did not hear us, the next start of this page locks again: the time of the last touch stays old. */
export function lock() { set({ me: null, asking: false, failed: false }); staffApi.post('/staff/auth/logout').then(() => setTouch(null), () => undefined) }
const waiting = new Map<string, string>()
/** One key for one wish: when no answer came, the next try with the same wish can not do it twice. */
export async function onceKey<T>(wish: object, send: (key: string) => Promise<T>): Promise<T> {
  const name = JSON.stringify(wish), key = waiting.get(name) ?? crypto.randomUUID()
  waiting.set(name, key)
  try { const done = await send(key); waiting.delete(name); return done } catch (e) { if (!(e instanceof ApiError && e.code === 'OFFLINE')) waiting.delete(name); throw e }
}
let asked = false
export const useStaff = () => useSyncExternalStore((cb) => { listeners.add(cb); if (fromServer && !asked) { asked = true; void askWho() } return () => { listeners.delete(cb) } }, () => state, () => before)

const words: Partial<Record<ApiError['code'], Text>> = {
  INVALID_CREDENTIALS: ['The email or the password is not right.', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'],
  ACCOUNT_LOCKED: ['Too many wrong tries. Wait 15 minutes, then try again.', 'محاولات خاطئة كثيرة. انتظر 15 دقيقة ثم حاول مجددًا.'],
  RATE_LIMITED: ['Too many tries. Wait a minute, then try again.', 'محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا.'],
  CODE_INVALID: ['This code is not right. The app shows a new one every 30 seconds.', 'هذا الرمز غير صحيح. يعرض التطبيق رمزًا جديدًا كل 30 ثانية.'],
  CODE_EXPIRED: ['That took too long. Start again with your password.', 'استغرق ذلك وقتًا طويلًا. ابدأ من جديد بكلمة المرور.'],
  OFFLINE: ['No answer from the server. Check the connection and try again.', 'لا جواب من الخادم. تحقق من الاتصال وحاول مجددًا.'],
}
export const signInError = (e: unknown): Text => (e instanceof ApiError ? words[e.code] : undefined) ?? ['Something went wrong on our side. Try again.', 'حدث خطأ من جهتنا. حاول مجددًا.']
