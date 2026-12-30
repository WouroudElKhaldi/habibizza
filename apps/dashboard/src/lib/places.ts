import { useEffect, useSyncExternalStore } from 'react'
import type { Schemas } from '@hbz/contracts'
import { branchName, type World } from './api'
import { fromServer } from './server'
import { staffApi, useStaff } from './staff'
import { askedBranch, useAskedBranch, useWorld } from './store'

type Place = Schemas['StaffBranch']
const none: Place[] = []
let list = none
const listeners = new Set<() => void>()
/** The branches of the server that this person works in. Every page that asks keeps the switch at the top fresh too. */
export async function readPlaces(signal?: AbortSignal): Promise<Place[]> {
  const { items } = await staffApi.get('/staff/branches', signal ? { signal } : {})
  if (JSON.stringify(items) !== JSON.stringify(list)) { list = items; listeners.forEach((f) => f()) }
  return items
}
/** The one that was chosen in this window. Before anything was chosen: the one with the name of the example, or the first. */
export const placeIn = (items: Place[], w: World, asked = askedBranch()) => items.find((b) => b.branch.id === asked) ?? items.find((b) => b.branch.name === branchName(w)[0]) ?? items[0]
/** Empty without the server, and until it answered. */
export function usePlaces(): { places: Place[]; here: Place | undefined } {
  const w = useWorld(), { me } = useStaff(), asked = useAskedBranch(), places = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb) } }, () => list, () => none), id = me?.id
  // A page that needs them says when there is no answer; the switch only waits for the next one.
  useEffect(() => { if (fromServer && id) void readPlaces().catch(() => undefined) }, [id])
  return { places, here: placeIn(places, w, asked) }
}
