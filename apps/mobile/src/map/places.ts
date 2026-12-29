import { areas, branchFor, branchName, distanceKm, nearestArea, type Address, type Point, type World } from '@hbz/fixtures'
import type { T } from '@hbz/shared'
import { nearest } from '../branch/pick'

const names: [string, string][] = [['Home', 'البيت'], ['Work', 'العمل']]
/** The two usual names are shown in the language of the app, whichever way they were saved. */
export const labelOf = (label: string, t: T) => { const n = names.find((x) => x.includes(label)); return n ? t(n[0], n[1]) : label }
export const areaOf = (area: string, t: T) => { const n = areas.find((x) => x.name.includes(area))?.name; return n ? t(n[0], n[1]) : area }
export const wayTo = (a: Address, t: T) => `${a.line1}${t(', ', '، ')}${areaOf(a.area, t)}`
/** Does any branch deliver there? A restaurant can move or change its area, so the pin decides and not what was saved. */
export const reaches = (all: World, a: Address) => branchFor(all, a) !== undefined
/** For the eye and for the screen reader: which area, and how far from the nearest restaurant. */
export function spokenPlace(all: World, p: Point, t: T) {
  const branch = nearest(all, p)[0], [en, ar] = branchName(all, branch?.id), several = all.branches.length > 1, us = several ? `our ${en} branch` : 'us', ourAr = several ? `من فرع ${ar}` : 'منا'
  const near = nearestArea(p), km = branch?.km ?? 0, close = distanceKm(near, p) < 2.5
  const far = km < 1 ? t(`${Math.round(km * 100) * 10} m from ${us}`, `على بعد ${Math.round(km * 100) * 10} م ${ourAr}`) : t(`${km.toFixed(1)} km from ${us}`, `على بعد ${km.toFixed(1)} كم ${ourAr}`)
  return { area: t(close ? near.name[0] : `Near ${near.name[0]}`, close ? near.name[1] : `قرب ${near.name[1]}`), far }
}
