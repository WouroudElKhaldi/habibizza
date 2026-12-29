import { Accuracy, getCurrentPositionAsync, requestForegroundPermissionsAsync } from 'expo-location'
import type { Found } from './locate'

/** Asks the phone, and only when the person presses the button. The place stays on this device. */
export async function locate(): Promise<Found> {
  try {
    if (!(await requestForegroundPermissionsAsync()).granted) return { ok: false, why: 'refused' }
    const p = await Promise.race([getCurrentPositionAsync({ accuracy: Accuracy.High }), new Promise<null>((done) => setTimeout(() => done(null), 15_000))])
    return p ? { ok: true, at: { latitude: p.coords.latitude, longitude: p.coords.longitude } } : { ok: false, why: 'unknown' }
  } catch { return { ok: false, why: 'unknown' } }
}
