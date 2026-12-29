'use client'
import { createContext, use, useCallback, useSyncExternalStore, type ReactNode } from 'react'
import { browserStorage, can, createStore, dirOf, formatMoney, translator, type Action, type Lang, type Staff, type Store, type Text, type World } from './api'
import { errorText } from './errors'
import { toast } from '@/ui/toast'

// ---- the fake restaurant, one store per window, made only in the browser ------
let store: Store | undefined
export const getStore = () => (store ??= createStore(browserStorage()))
const subscribeWorld = (cb: () => void) => getStore().subscribe(cb)

// ---- small values kept for this window (person) or this browser (language, sound) ------
const local = new Map<string, Set<() => void>>()
function useKept(key: string, area: 'session' | 'local'): [string | null, (v: string) => void] {
  const box = () => (area === 'session' ? sessionStorage : localStorage)
  const value = useSyncExternalStore(
    useCallback((cb) => { const s = local.get(key) ?? new Set(); local.set(key, s.add(cb)); const other = (e: StorageEvent) => { if (area === 'local' && (e.key === key || e.key === null)) cb() }; addEventListener('storage', other); return () => { s.delete(cb); removeEventListener('storage', other) } }, [key, area]),
    () => { try { return box().getItem(key) } catch { return null } },
    () => null,
  )
  return [value, (v) => { try { box().setItem(key, v) } catch { /* private window: lasts until reload */ } local.get(key)?.forEach((f) => f()) }]
}
/** Frames in one tab share sessionStorage, so a named frame keeps its own person. `?as=waiter` in the address signs that role in. */
let personKey: string | undefined
function keyOfPerson() {
  if (typeof window === 'undefined') return 'hbz-person'
  if (!personKey) {
    personKey = window.self !== window.top && window.name ? `hbz-person:${window.name}` : 'hbz-person'
    const as = new URLSearchParams(location.search).get('as')
    if (as) try { sessionStorage.setItem(personKey, as) } catch { /* private window */ }
  }
  return personKey
}
/** A staff id, or a role key when the window was opened with `?as=`. */
export const usePersonId = () => useKept(keyOfPerson(), 'session')
/** How a waiter likes to see the tables: 'plan', 'orders' or 'list'. */
export const useFloorView = () => useKept('hbz-floor-view', 'local')
export const useSound = () => useKept('hbz-sound', 'local')
export function useLang(): [Lang, (l: Lang) => void] {
  const [v, set] = useKept('hbz-lang', 'local')
  return [v === 'ar' ? 'ar' : 'en', set]
}
export const useT = () => translator(useLang()[0])
/** For texts that already come as [English, Arabic]. */
export function usePick() { const [lang] = useLang(); return (x: Text) => x[lang === 'ar' ? 1 : 0] }
export function useMoney() {
  const [lang] = useLang(); const { settings } = useWorld()
  return (minor: number, currency = settings.currency) => { const s = formatMoney(minor, currency, lang); return lang === 'ar' ? `\u2066${s}\u2069` : s } // isolated, or "$3.00" turns into "3.00$" inside an Arabic sentence
}

// ---- world ------
const WorldContext = createContext<World | null>(null)
/** "Empty" in the demo panel: the same restaurant on its very first morning. Every list shows its empty state. */
const emptied = (w: World): World => ({ ...w, orders: [], sessions: {}, calls: [], payments: [], refunds: [], audit: [], promos: [], products: [], tables: w.tables.map(({ sessionId: _gone, ...t }) => t) })

let lastRaw: World | undefined, lastView: World | undefined
function snapshot() {
  const raw = getStore().get()
  if (raw !== lastRaw) { lastRaw = raw; lastView = raw.demo.screen === 'empty' ? emptied(raw) : raw }
  return lastView as World
}
export function WorldGate({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const world = useSyncExternalStore<World | null>(subscribeWorld, snapshot, () => null)
  return world ? <WorldContext value={world}>{children}</WorldContext> : fallback
}
export function useWorld() {
  const w = use(WorldContext)
  if (!w) throw new Error('useWorld needs <WorldGate>')
  return w
}
export function useMe(): Staff | undefined {
  const w = useWorld(); const [id] = usePersonId()
  const known = w.staff.find((s) => s.id === id)
  if (known) return known.status === 'ACTIVE' ? known : undefined
  // Only in the demo: a new window starts as the owner. The real dashboard shows the sign-in page here.
  const holder = (key: string) => { const role = w.roles.find((r) => r.key === key); return role && w.staff.find((s) => s.status === 'ACTIVE' && s.roleIds.includes(role.id)) }
  return (id ? holder(id) : undefined) ?? holder('owner')
}
export function useCan() {
  const w = useWorld(); const me = useMe()
  return (...anyOf: string[]) => !!me && anyOf.some((p) => can(w, me.id, p))
}

// ---- changes ------
type Unsigned<A> = A extends { by: string } ? Omit<A, 'by'> : A
/** Sends an action as the person who is signed in. A refusal is always shown; `done` is shown on success. */
export function useAct() {
  const me = useMe()
  return (a: Unsigned<Action>, done?: Text, undo?: () => void): boolean => {
    const r = getStore().dispatch({ by: me?.id ?? '', ...a } as Action)
    if (!r.ok) toast({ text: errorText[r.code], tone: 'bad' })
    else if (done) toast({ text: done, tone: 'good', ...(undo ? { undo } : {}) })
    return r.ok
  }
}

// ---- clock: one timer for the whole window ------
let now = 0
const ticking = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
export function useNow() {
  return useSyncExternalStore(
    (cb) => { ticking.add(cb); timer ??= setInterval(() => { now = Date.now(); ticking.forEach((f) => f()) }, 1000); return () => { ticking.delete(cb); if (!ticking.size) { clearInterval(timer); timer = undefined } } },
    () => (now ||= Date.now()),
    () => 0,
  )
}
export { dirOf }
