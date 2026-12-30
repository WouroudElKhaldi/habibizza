'use client'
import { createContext, use, useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { browserStorage, can, createStore, dirOf, openBranches, permissionsOf, worksIn, formatMoney, translator, type Action, type Lang, type Staff, type Store, type Text, type World } from './api'
import { errorText } from './errors'
import { fromServer, siteOf, siteState, watchSite } from './server'
import { useStaff } from './staff'
import { toast } from '@/ui/toast'

// ---- the fake restaurant, one store per window, made only in the browser ------
let base: Store | undefined
const all = () => (base ??= createStore(browserStorage()))
/** The restaurant as this window sees it: always the branch it stands in. */
const here: Store = { get: (b) => all().get(b ?? branchHere()), dispatch: (a, b) => all().dispatch(a, b ?? branchHere()), subscribe: (cb) => all().subscribe(cb) }
export const getStore = () => here
const subscribeWorld = (cb: () => void) => { const off = [all().subscribe(cb), hear(keyOf('branch'), cb), hear(keyOf('person'), cb), hear(SITE, cb)]; return () => off.forEach((f) => f()) }

// ---- small values kept for this window (person) or this browser (language, sound) ------
const local = new Map<string, Set<() => void>>()
const hear = (key: string, cb: () => void) => { const s = local.get(key) ?? new Set(); local.set(key, s.add(cb)); return () => { s.delete(cb) } }
const keep = (box: Storage, key: string, v: string) => { try { box.setItem(key, v) } catch { /* private window: lasts until reload */ } local.get(key)?.forEach((f) => f()) }
const kept = (key: string) => { try { return sessionStorage.getItem(key) } catch { return null } }
function useKept(key: string, area: 'session' | 'local'): [string | null, (v: string) => void] {
  const box = () => (area === 'session' ? sessionStorage : localStorage)
  const value = useSyncExternalStore(
    useCallback((cb) => { const off = hear(key, cb); const other = (e: StorageEvent) => { if (area === 'local' && (e.key === key || e.key === null)) cb() }; addEventListener('storage', other); return () => { off(); removeEventListener('storage', other) } }, [key, area]),
    () => { try { return box().getItem(key) } catch { return null } },
    () => null,
  )
  return [value, (v) => keep(box(), key, v)]
}
/** Frames in one tab share sessionStorage, so a named frame keeps its own person and branch. `?as=waiter&branch=tripoli` in the address sets both. */
const keys: { person?: string; branch?: string } = {}
function keyOf(what: 'person' | 'branch'): string {
  if (typeof window === 'undefined') return `hbz-${what}`
  if (!keys[what]) {
    const key = (keys[what] = window.self !== window.top && window.name ? `hbz-${what}:${window.name}` : `hbz-${what}`)
    const asked = new URLSearchParams(location.search).get(what === 'person' ? 'as' : 'branch')
    if (asked) try { sessionStorage.setItem(key, asked) } catch { /* private window */ }
  }
  return keys[what] as string
}
/** The branch this window works in. Someone from one branch is always in their own. */
function branchHere(): string {
  const w = all().get(), asked = kept(keyOf('branch')), id = w.branches.some((b) => b.id === asked) && asked ? asked : w.branch
  const own = w.staff.find((s) => s.id === kept(keyOf('person')))?.branches
  return own?.length && !own.includes(id) ? own.find((x) => w.branches.some((b) => b.id === x)) ?? id : id
}
export const setBranch = (id: string) => keep(sessionStorage, keyOf('branch'), id)
/** What was chosen in this window, before anybody checks whether it exists. */
export const askedBranch = () => kept(keyOf('branch'))
export const useAskedBranch = () => useKept(keyOf('branch'), 'session')[0]
/** What a visitor of the website looks at. Only branches that are open to the public. */
const SITE = 'hbz-site-branch'
function branchOnSite(): string { const w = all().get(), list = openBranches(w), asked = kept(SITE); return (list.find((b) => b.id === asked) ?? list[0])?.id ?? w.branch }
export const setSiteBranch = (id: string) => keep(sessionStorage, SITE, id)
/** A staff id, or a role key when the window was opened with `?as=`. */
export const usePersonId = () => useKept(keyOf('person'), 'session')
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

const shown = new WeakMap<World, World>()
/** The same world gives the same object: React compares them. */
function show(raw: World): World {
  if (raw.demo.screen !== 'empty') return raw
  const e = shown.get(raw) ?? emptied(raw)
  shown.set(raw, e)
  return e
}
const staffWorld = () => show(all().get(branchHere())), siteWorld = () => show(all().get(branchOnSite()))
const watchServer = (cb: () => void) => watchSite(cb, () => kept(SITE), (f) => hear(SITE, f)), noServer = { world: null, failed: false }
/** `lost`: shown instead of `fallback` when the server gives no answer. */
export function WorldGate({ site, children, fallback, lost }: { site: boolean; children: ReactNode; fallback: ReactNode; lost: ReactNode }) {
  return site && fromServer ? <ServerGate fallback={fallback} lost={lost}>{children}</ServerGate> : <PretendGate site={site} fallback={fallback}>{children}</PretendGate>
}
function ServerGate({ children, fallback, lost }: { children: ReactNode; fallback: ReactNode; lost: ReactNode }) {
  const { world, failed } = useSyncExternalStore(watchServer, siteState, () => noServer)
  return world ? <WorldContext value={world}>{children}</WorldContext> : failed ? lost : fallback
}
function PretendGate({ site, children, fallback }: { site: boolean; children: ReactNode; fallback: ReactNode }) {
  const world = useSyncExternalStore<World | null>(subscribeWorld, site ? siteWorld : staffWorld, () => null)
  return world ? <WorldContext value={world}>{children}</WorldContext> : fallback
}
export function useWorld() {
  const w = use(WorldContext)
  if (!w) throw new Error('useWorld needs <WorldGate>')
  return w
}
/** Every branch as its own restaurant, in the order they were added. */
export function useBranches(): World[] { const w = useWorld(); return w.branches.map((b) => (w.hours ? siteOf(b.id) ?? w : show(all().get(b.id)))) }
export function useMe(): Staff | undefined {
  const w = useWorld(), { me: real } = useStaff(); const [id] = usePersonId()
  // On a page that reads from the server the list holds the real person.
  const known = w.staff.find((s) => s.id === real?.id) ?? w.staff.find((s) => s.id === id)
  if (known) return known.status === 'ACTIVE' ? known : undefined
  // Only in the demo: a new window starts as the owner. The real dashboard shows the sign-in page here.
  const holder = (key: string) => { const role = w.roles.find((r) => r.key === key); const fits = w.staff.filter((s) => s.status === 'ACTIVE' && role && s.roleIds.includes(role.id)); return fits.find((s) => worksIn(s, w.branch)) ?? fits[0] }
  return (id ? holder(id) : undefined) ?? holder('owner')
}
export function useCan() {
  const w = useWorld(), me = useMe(), { me: real } = useStaff()
  return (...anyOf: string[]) => (real ? anyOf.some((p) => real.permissions.includes(p)) : !!me && anyOf.some((p) => can(w, me.id, p)))
}
/** Every permission this person has. */
export function useMine(): Set<string> { const w = useWorld(), me = useMe(), { me: real } = useStaff(); return real ? new Set(real.permissions) : permissionsOf(w, me?.id ?? '') }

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

/** For pages that can stand on the server: true when it is done. `Connected` puts the server behind it. */
export type Send = (a: Unsigned<Action>, done?: Text, undo?: () => void) => Promise<boolean>
const SendContext = createContext<Send | null>(null)
const MoreContext = createContext<(() => Promise<void>) | undefined>(undefined)
export const OfficeContext = ({ world, send, more, children }: { world: World; send: Send; more?: (() => Promise<void>) | undefined; children: ReactNode }) => <WorldContext value={world}><SendContext value={send}><MoreContext value={more}>{children}</MoreContext></SendContext></WorldContext>
/** Gets the next part of a long list from the server, when there is one. */
export const useMore = () => use(MoreContext)
export function useSend(): Send {
  const server = use(SendContext), act = useAct()
  return server ?? ((a, done, undo) => Promise.resolve(act(a, done, undo)))
}

/** One thing at a time: while the answer is on its way, a second tap does nothing. */
export function useBusy(): [boolean, (job: () => Promise<unknown>) => void] {
  const [busy, setBusy] = useState(false), running = useRef(false)
  return [busy, (job) => { if (running.current) return; running.current = true; setBusy(true); void job().finally(() => { running.current = false; setBusy(false) }) }]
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
