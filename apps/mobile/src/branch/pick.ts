import { branchFor, branchOfOrder, distanceKm, openBranches, pointOf, viewOf, type Action, type Address, type Order, type Point, type World } from '@hbz/fixtures'

/** Open branches with the nearest first. Without a place they stay in the order of the owner. */
export function nearest(all: World, at?: Point): { id: string; km?: number }[] {
  const list = openBranches(all).map((b) => ({ id: b.id, ...(at ? { km: distanceKm(viewOf(all, b.id).settings, at) } : {}) }))
  return at ? list.sort((a, b) => (a.km ?? 0) - (b.km ?? 0)) : list
}
/** Where this person goes to: the branch they chose, otherwise the nearest one. A chosen branch that has closed for good is forgotten. */
export const visited = (all: World, chosen: string, address?: Address): string => openBranches(all).find((b) => b.id === chosen)?.id ?? nearest(all, pointOf(address))[0]?.id ?? all.branch
/** Who makes the food. If nobody delivers to the address, the menu still shows the branch where it can be picked up. */
export const servedBy = (all: World, me: { fulfilment: 'DELIVERY' | 'PICKUP'; branchId: string }, address?: Address): string =>
  (me.fulfilment === 'DELIVERY' ? branchFor(all, address) : undefined) ?? visited(all, me.branchId, address)

/** An order belongs to the branch that took it, wherever the phone is now. */
export function branchOfAction(all: World, a: Action, now: string): string {
  switch (a.type) {
    case 'order.pay': case 'order.payWith': case 'order.cancel': case 'order.tip': case 'order.rate': return branchOfOrder(all, a.id) ?? now
    default: return now
  }
}
export const ordersOf = (all: World, ids: string[]): Order[] => all.branches.flatMap((b) => viewOf(all, b.id).orders.filter((o) => ids.includes(o.id)))
