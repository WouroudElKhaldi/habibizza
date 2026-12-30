import { halalFor, type Order, type Product } from '@hbz/fixtures'

/** Dishes for you, as the server chooses them: first what they had, most often and then latest; after that the rest of the same categories, as on the menu. Without a delivered order: none. */
export function dishesForYou(menu: Product[], orders: Order[]): Product[] {
  const done = orders.filter((o) => o.status === 'DELIVERED').sort((a, b) => b.createdAt - a.createdAt).map((o) => o.lines.filter((l) => !l.voided))
  const had = new Map<string, number>()
  for (const lines of done) for (const id of new Set(lines.flatMap((l) => l.pick.other ? [l.pick.productId, l.pick.other] : [l.pick.productId]))) had.set(id, (had.get(id) ?? 0) + 1)
  // The map keeps the latest first, and sorting leaves equal ones in their place.
  const again = [...had].sort((a, b) => b[1] - a[1]).flatMap(([id]) => menu.find((p) => p.id === id) ?? []), liked = new Set(again.map((p) => p.category))
  // Who has only ever eaten halal is not offered anything else.
  const onlyHalal = done.every((lines) => lines.every((l) => l.halal))
  return [...again, ...menu.filter((p) => !had.has(p.id) && liked.has(p.category) && (!onlyHalal || halalFor(p).status === 'HALAL'))]
}
