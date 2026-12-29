import type { World } from '@hbz/fixtures'
import type { Me } from '../state/app'
import { seatOf, type At } from './code'

/** The table page lives at /t on the same address as this app at /app, and shares its saved restaurant. */
const near = () => typeof window !== 'undefined' && /^\/app(\/|$)/.test(window.location.pathname)
const key = (k: string) => 'hbz-' + k
/** Opens the table page in this window, in the same language, colours and size of text. False: it cannot be reached from here. */
export function openTable(token: string, me: Pick<Me, 'lang' | 'theme' | 'bigText' | 'contact'>): boolean {
  if (!near()) return false
  const put = (k: string, v: string) => (v ? sessionStorage.setItem(key(k), v) : sessionStorage.removeItem(key(k)))
  put('from', 'app'); put('lang', me.lang); put('theme', me.theme === 'system' ? '' : me.theme); put('big', me.bigText ? '1' : ''); put('name', me.contact.name.trim().split(' ')[0] ?? '')
  window.location.assign(`/t/${encodeURIComponent(token)}`)
  return true
}
/** The table this window sat down at, if the party is still there. */
export const mySeat = (all: World): At | undefined => (near() ? seatOf(all, sessionStorage.getItem(key('session')) ?? '', sessionStorage.getItem(key('guest')) ?? '') : undefined)
