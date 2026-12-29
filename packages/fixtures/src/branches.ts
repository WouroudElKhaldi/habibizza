import type { Text } from '@hbz/shared'
import { distanceKm, inDeliveryArea, pointOf } from './places'
import type { Address, Branch, BranchPart, Settings, World } from './types'

/**
 * One business, many restaurants. The menu, prices, offers, looks, staff and roles are one for all.
 * What belongs to one place is its own: floor plan, tables, orders, till, what is sold out, hours, address and delivery.
 *
 * Saved is the main branch as it always was, with the others next to it in `parts`. Every rule and every screen
 * gets `viewOf(all, id)`: a World that looks as if this branch were the only one.
 */
const own = ['soldOut', 'soldOutProducts', 'tables', 'plan', 'sessions', 'orders', 'calls', 'drawers', 'payments', 'refunds'] as const satisfies readonly (keyof World)[]
export const ownSettings = ['latitude', 'longitude', 'deliveryKm', 'deliveryFeeMinor', 'minOrderMinor', 'codLimitMinor', 'autoRejectMin', 'prepMin', 'openHour', 'closeHour', 'paused', 'contactPhone', 'contactEmail', 'addressEn', 'addressAr'] as const satisfies readonly (keyof Settings)[]
const pickOf = <T extends object, K extends keyof T>(o: T, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as { [P in K]: T[P] }
export const partOf = (w: World): BranchPart => ({ ...pickOf(w, own), settings: pickOf(w.settings, ownSettings) })

export function viewOf(all: World, id?: string): World {
  const part = id === undefined || id === all.branch ? undefined : all.parts[id]
  return part && id ? { ...all, ...part, settings: { ...all.settings, ...part.settings }, branch: id } : all
}
/** The other way: a view that a rule has changed goes back to its place. */
export function putBack(all: World, view: World): World {
  if (view.branch === all.branch) return view
  const kept = partOf(all)
  return { ...view, ...kept, settings: { ...view.settings, ...kept.settings }, branch: all.branch, parts: { ...view.parts, [view.branch]: partOf(view) } }
}

export const openBranches = (w: World) => w.branches.filter((b) => b.active)
export const branchOf = (w: World, id = w.branch): Branch | undefined => w.branches.find((b) => b.id === id)
export const branchName = (w: World, id = w.branch): Text => branchOf(w, id)?.name ?? ['', '']
/** Table codes and order numbers are different in every branch, so a printed code always finds its own. */
export const branchOfToken = (all: World, token: string) => all.branches.find((b) => viewOf(all, b.id).tables.some((t) => t.token === token))?.id
export const branchOfOrder = (all: World, orderId: string) => all.branches.find((b) => viewOf(all, b.id).orders.some((o) => o.id === orderId))?.id
/** Who brings it: the nearest open branch that reaches this place. */
export function branchFor(all: World, a?: Address): string | undefined {
  const at = pointOf(a)
  if (!at) return a?.inZone ? all.branch : undefined
  const near = openBranches(all).map((b) => ({ id: b.id, s: viewOf(all, b.id).settings })).filter((x) => inDeliveryArea(x.s, at)).sort((x, y) => distanceKm(x.s, at) - distanceKm(y.s, at))
  return near[0]?.id
}
/** Permissions that change something for every branch: only for people who work in all of them. */
export const forAllBranches = ['menu.manage', 'menu.price', 'media.upload', 'promotions.manage', 'looks.manage', 'looks.publish', 'roles.manage']
export const worksIn = (s: { branches?: string[] }, id: string) => !s.branches?.length || s.branches.includes(id)
