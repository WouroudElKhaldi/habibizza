import type { LatLng } from '@hbz/shared'

export type Found = { ok: true; at: LatLng } | { ok: false; why: 'refused' | 'unknown' }
/** Asks the browser, and only when the person presses the button. The place stays on this device. */
export const locate = (): Promise<Found> => new Promise((done) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) { done({ ok: false, why: 'unknown' }); return }
  navigator.geolocation.getCurrentPosition(
    (p) => done({ ok: true, at: { latitude: p.coords.latitude, longitude: p.coords.longitude } }),
    (e) => done({ ok: false, why: e.code === e.PERMISSION_DENIED ? 'refused' : 'unknown' }),
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 })
})
