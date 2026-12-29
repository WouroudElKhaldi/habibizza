'use client'
import { useSyncExternalStore } from 'react'
import { branchOfToken, browserStorage, createStore, openBranches, viewOf, type Store, type World } from '@hbz/fixtures'

let store: Store | undefined
export const getStore = () => (store ??= createStore(browserStorage()))
const subscribe = (cb: () => void) => getStore().subscribe(cb)
/** Every branch together. Null while the page is still on the server. */
export const useWorld = () => useSyncExternalStore<World | null>(subscribe, () => getStore().get(), () => null)
/** The branch of a table code. A party keeps its branch when its code was replaced while it sat there. */
export const branchAt = (all: World, token: string, sessionId: string) => branchOfToken(all, token) ?? all.branches.find((b) => viewOf(all, b.id).sessions[sessionId])?.id ?? all.branch
/** All tables, in groups by branch, without branches that are closed for good. */
export const tablesByBranch = (all: World) => openBranches(all).map((b) => ({ id: b.id, name: b.name, tables: viewOf(all, b.id).tables }))

/** One browser window is one guest, so four windows can play four people. */
export const memory = {
  get: (k: string) => sessionStorage.getItem('hbz-' + k),
  set: (k: string, v: string) => sessionStorage.setItem('hbz-' + k, v),
  drop: (k: string) => sessionStorage.removeItem('hbz-' + k),
}
