import { emptyWorld, SCHEMA } from './seed'
import { putBack, viewOf } from './branches'
import { act, seedWorld, withBranches } from './world'
import type { Action, Result, World } from './types'

/** Where the fake restaurant is kept. Web: shared by every window. Phone: this phone only. */
export type Storage = { read(): string | null; write(s: string): void; changed(cb: () => void): () => void }
/** `get(id)` is one branch as if it were the only one; without an id it is the main one, with all the others inside. */
export type Store = { get(branch?: string): World; subscribe(cb: () => void): () => void; dispatch(a: Action, branch?: string): Result }

const KEY = 'habibizza-demo'
/** The browser's own `storage` event reaches the other windows once the new value can be read there. (A BroadcastChannel message came too early.) */
export function browserStorage(): Storage {
  return {
    read: () => localStorage.getItem(KEY),
    write: (s) => localStorage.setItem(KEY, s),
    changed: (cb) => {
      const on = (e: StorageEvent) => { if (e.key === KEY) cb() }
      addEventListener('storage', on)
      return () => removeEventListener('storage', on)
    },
  }
}
export function memoryStorage(): Storage {
  let v: string | null = null
  return { read: () => v, write: (s) => { v = s }, changed: () => () => {} }
}

/** A restaurant saved while the contact details were examples gets the owner's, and keeps everything else, such as its floor plan. */
function ownContact(w: World): World {
  const { contactPhone, contactEmail } = emptyWorld().settings, s = w.settings
  if (s.contactPhone === '+961 1 000 000') s.contactPhone = contactPhone
  if (s.contactEmail === 'hello@habibizza.example') s.contactEmail = contactEmail
  return w
}

export function createStore(storage: Storage, now = () => Date.now()): Store {
  // A window with newer code saved this. This older window must not write over it: it keeps working alone until it is reloaded.
  let behind = false
  let world: World | undefined
  const load = (): World => {
    try {
      const w = JSON.parse(storage.read() ?? 'null') as World | null
      behind = !!w && w.schema > SCHEMA
      if (w && w.schema === SCHEMA) { if (w.branches) return ownContact(w); const grown = withBranches(ownContact(w), now()); save(grown); return grown }
    } catch { /* broken data: start fresh */ }
    if (behind && world) return world
    const fresh = seedWorld(now())
    save(fresh)
    return fresh
  }
  const save = (w: World) => { if (!behind) storage.write(JSON.stringify(w)) }
  let live = (world = load())
  const subs = new Set<() => void>(), views = new Map<string, World>()
  let viewsOf = live
  // The same branch gives the same object until something changes: React compares them.
  const view = (id?: string) => { if (viewsOf !== live) { views.clear(); viewsOf = live } const v = views.get(id ?? '') ?? viewOf(live, id); views.set(id ?? '', v); return v }
  storage.changed(() => { world = live = load(); subs.forEach((f) => f()) })
  return {
    get: view,
    subscribe: (cb) => { subs.add(cb); return () => { subs.delete(cb) } },
    dispatch: (a, branch) => {
      // Always start from what the other windows wrote last.
      const all = load(), next = { world: all, result: { ok: true } as Result }
      // The automatic kitchen cooks in every branch; everything else happens in one.
      for (const id of a.type === 'demo.tick' ? all.branches.map((b) => b.id) : [branch]) {
        const from = viewOf(next.world, id), r = act(from, a, now())
        next.result = r.result
        if (r.result.ok && r.world !== from) next.world = a.type === 'demo.reset' ? r.world : putBack(next.world, r.world)
      }
      if (next.result.ok && next.world !== live) { world = live = next.world; save(live); subs.forEach((f) => f()) }
      return next.result
    },
  }
}
