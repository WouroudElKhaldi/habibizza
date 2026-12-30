import { useEffect, useState } from 'react'
import { fromServer } from '@/lib/server'
import { staffApi as api } from '@/lib/staff'

const EVERY = 10_000
/** Sends where this phone is while a trip is on its way, so that the customer can follow it. Only then: nobody follows a rider who is not on a trip. */
export function useSharedPlace(on: boolean): 'on' | 'off' | undefined {
  const [state, setState] = useState<'on' | 'off'>()
  useEffect(() => {
    if (!on || !fromServer) return
    if (!('geolocation' in navigator)) { queueMicrotask(() => setState('off')); return }
    let last = 0
    const id = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
      setState('on')
      if (Date.now() - last < EVERY) return
      last = Date.now()
      // One place that got lost does not matter: the next one follows.
      api.post('/staff/deliveries/location', { body: { latitude: coords.latitude, longitude: coords.longitude, accuracyM: Math.round(coords.accuracy), at: new Date(timestamp).toISOString() } }).catch(() => undefined)
    }, () => setState('off'), { enableHighAccuracy: true, maximumAge: EVERY })
    return () => { navigator.geolocation.clearWatch(id); setState(undefined) }
  }, [on])
  return on ? state : undefined
}
