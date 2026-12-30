import { newId } from '../../src/ids.ts'
import type { restaurant } from '../base/people.ts'

/** An order straight in the database: 16.50 dollars, to collect. */
export async function order({ prisma }: Pick<Awaited<ReturnType<typeof restaurant>>, 'prisma'>, branchId: string, more: object = {}) {
  const id = newId()
  await prisma.order.create({ data: { id, branchId, fulfilment: 'PICKUP', currency: 'USD', currencyExponent: 2, subtotalMinor: 1_650n, totalMinor: 1_650n, paymentMethod: 'CASH_ON_PICKUP', contactName: 'Lina Example', contactPhone: '+96100000001', status: 'CONFIRMED', ...more } })
  return id
}
