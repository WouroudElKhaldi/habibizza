import type { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { emit } from '../../outbox.ts'

// BR-51: counted stock. A dish without a number is not counted. A half and half takes one of each.

type Line = { productId: string | null; otherHalfProductId?: string | null; quantity: number }
/** Always in the same order, so that two orders never wait for each other. */
function amounts(lines: readonly Line[]) {
  const all = new Map<string, number>()
  for (const l of lines) for (const id of new Set([l.productId, l.otherHalfProductId])) if (id) all.set(id, (all.get(id) ?? 0) + l.quantity)
  return [...all].toSorted(([a], [b]) => (a < b ? -1 : 1))
}
/** Takes what an order needs, or refuses it when there is not enough. */
export async function takeStock(db: Database, branchId: string, lines: readonly (Line & { id?: string | undefined; tableGuestId: string | null; productName: string; productNameAr: string | null })[]) {
  if (!db.inTransaction) throw new Error('Stock is taken together with the order')
  for (const [productId, quantity] of amounts(lines)) {
    const [row] = await db.q.$queryRaw<{ stock_count: number }[]>`SELECT stock_count FROM branch_product_availability WHERE branch_id = ${branchId}::uuid AND product_id = ${productId}::uuid AND stock_count IS NOT NULL FOR UPDATE`
    if (!row) continue
    if (row.stock_count < quantity) throw new DomainError('ITEM_UNAVAILABLE', { items: lines.filter((l) => l.productId === productId || l.otherHalfProductId === productId).map((l) => ({ id: l.id, guestId: l.tableGuestId, missing: [{ name: l.productName, nameAr: l.productNameAr }], left: row.stock_count })) })
    await db.q.branchProductAvailability.update({ where: { branchId_productId: { branchId, productId } }, data: { stockCount: { decrement: quantity } } })
    if (row.stock_count === quantity) await emit(db, { type: 'menu.availability', about: productId, data: { productId, isAvailable: false }, live: [`branch:${branchId}`] })
  }
}
/** After an order ended: what the kitchen has not started goes back. */
export async function returnStock(db: Database, orderId: string) {
  const { branchId, items } = await db.q.order.findUniqueOrThrow({ where: { id: orderId }, select: { branchId: true, items: { where: { kitchenStage: 'QUEUED', adjustments: { none: { type: 'VOID' } } } } } })
  await putBack(db, branchId, items)
}
export async function putBack(db: Database, branchId: string, items: readonly Line[]) {
  for (const [productId, quantity] of amounts(items)) {
    const [row] = await db.q.branchProductAvailability.updateManyAndReturn({ where: { branchId, productId, stockCount: { not: null } }, data: { stockCount: { increment: quantity } }, select: { stockCount: true } })
    // It was sold out until now.
    if (row?.stockCount === quantity) await emit(db, { type: 'menu.availability', about: productId, data: { productId, isAvailable: true }, live: [`branch:${branchId}`] })
  }
}
