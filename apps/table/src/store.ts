'use client'
import { useSyncExternalStore } from 'react'
import { browserStorage, createStore, type Store, type World } from '@hbz/fixtures'

let store: Store | undefined
export const getStore = () => (store ??= createStore(browserStorage()))
const subscribe = (cb: () => void) => getStore().subscribe(cb)
/** Null while the page is still on the server. */
export const useWorld = () => useSyncExternalStore<World | null>(subscribe, () => getStore().get(), () => null)

/** One browser window is one guest, so four windows can play four people. */
export const memory = {
  get: (k: string) => sessionStorage.getItem('hbz-' + k),
  set: (k: string, v: string) => sessionStorage.setItem('hbz-' + k, v),
  drop: (k: string) => sessionStorage.removeItem('hbz-' + k),
}
