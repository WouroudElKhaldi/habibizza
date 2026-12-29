import { areas, distanceKm, inDeliveryArea, nearestArea, pointOf, type Address, type Point, type World } from '@hbz/fixtures'
import type { T } from '@hbz/shared'

const names: [string, string][] = [['Home', 'البيت'], ['Work', 'العمل']]
/** The two usual names are shown in the language of the app, whichever way they were saved. */
export const labelOf = (label: string, t: T) => { const n = names.find((x) => x.includes(label)); return n ? t(n[0], n[1]) : label }
export const areaOf = (area: string, t: T) => { const n = areas.find((x) => x.name.includes(area))?.name; return n ? t(n[0], n[1]) : area }
export const wayTo = (a: Address, t: T) => `${a.line1}${t(', ', '، ')}${areaOf(a.area, t)}`
/** The restaurant can move or change its area, so the pin decides and not what was saved. */
export const reaches = (w: World, a: Address) => { const p = pointOf(a); return p ? inDeliveryArea(w.settings, p) : a.inZone }
/** For the eye and for the screen reader: which area, and how far from the restaurant. */
export function spokenPlace(w: World, p: Point, t: T) {
  const near = nearestArea(p), km = distanceKm(w.settings, p), close = distanceKm(near, p) < 2.5
  const far = km < 1 ? t(`${Math.round(km * 100) * 10} m from us`, `على بعد ${Math.round(km * 100) * 10} م منا`) : t(`${km.toFixed(1)} km from us`, `على بعد ${km.toFixed(1)} كم منا`)
  return { area: t(close ? near.name[0] : `Near ${near.name[0]}`, close ? near.name[1] : `قرب ${near.name[1]}`), far }
}
