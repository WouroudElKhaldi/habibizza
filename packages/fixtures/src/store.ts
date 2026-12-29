import { emptyWorld, SCHEMA } from './seed'
import { act, seedWorld } from './world'
import type { Action, Result, World } from './types'

/** Where the fake restaurant is kept. Web: shared by every window. Phone: this phone only. */
export type Storage = { read(): string | null; write(s: string): void; changed(cb: () => void): () => void }
export type Store = { get(): World; subscribe(cb: () => void): () => void; dispatch(a: Action): Result }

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
      if (w && w.schema === SCHEMA) return ownContact(w)
    } catch { /* broken data: start fresh */ }
    if (behind && world) return world
    const fresh = seedWorld(now())
    save(fresh)
    return fresh
  }
  const save = (w: World) => { if (!behind) storage.write(JSON.stringify(w)) }
  let live = (world = load())
  const subs = new Set<() => void>()
  storage.changed(() => { world = live = load(); subs.forEach((f) => f()) })
  return {
    get: () => live,
    subscribe: (cb) => { subs.add(cb); return () => { subs.delete(cb) } },
    dispatch: (a) => {
      // Always start from what the other windows wrote last.
      const next = act(load(), a, now())
      if (next.result.ok && next.world !== live) { world = live = next.world; save(live); subs.forEach((f) => f()) }
      return next.result
    },
  }
}
