import type { Schemas } from '@hbz/contracts'
import type { Order } from '@hbz/fixtures'
import { lineFromServer } from './orders-from-server'

/** A trip as the page of the rider knows it: an order with an address. `me`: whose page it is. */
export function tripFromServer(d: Schemas['Delivery'], me: string): Order {
  const a = d.address, made = Date.parse(d.createdAt), place = typeof a.latitude === 'number' && typeof a.longitude === 'number' ? { latitude: a.latitude, longitude: a.longitude } : {}
  return {
    // One order, one trip. The steps go by the id of the trip.
    id: d.id, number: Number(d.orderNumber), status: d.orderStatus, fulfilment: 'DELIVERY', source: 'APP', contact: { name: a.contactName ?? '', phone: a.contactPhone ?? '' }, ...(a.note ? { note: a.note } : {}),
    address: { id: d.id, label: '', line1: [a.line1, a.line2].filter(Boolean).join(', '), area: a.area ?? '', city: a.city ?? '', inZone: true, ...(a.instructions ? { instructions: a.instructions } : {}), ...place },
    lines: d.items.map((l) => lineFromServer(l, made)), quote: { subtotalMinor: d.collectMinor, discountMinor: 0, deliveryFeeMinor: 0, serviceChargeMinor: 0, taxMinor: 0, taxIncludedMinor: 0, tipMinor: 0, totalMinor: d.collectMinor, currency: 'USD' },
    // Nothing to collect on a running trip means that everything is paid.
    payment: { method: 'CASH_ON_DELIVERY', status: d.collectMinor > 0 ? 'UNPAID' : 'CAPTURED' }, createdAt: made, dueAt: d.dueAt ? Date.parse(d.dueAt) : made, etaMin: 0, stageStartedAt: made, stageExpectedSec: 0, history: [], auto: false,
    delivery: { id: d.id, status: d.status, code: '', riderId: me, ...(d.riderName ? { riderName: d.riderName } : {}) },
  }
}
