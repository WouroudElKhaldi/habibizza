import { expect, it } from 'vitest'
import type { Schemas } from '@hbz/contracts'
import { learnIngredients, nextStages, seedWorld } from '@hbz/fixtures'
import { orderFromServer, ticketsFromServer } from '../../apps/dashboard/src/office/orders-from-server'
import { NOW } from './help'

const dish = (o: Partial<Schemas['KitchenItem']>): Schemas['KitchenItem'] => ({ id: 'd1', orderNumber: '1042', tableNumber: null, fulfilment: 'DELIVERY', name: 'Diavola', nameAr: 'ديافولا', variantName: 'Medium', variantNameAr: null, choices: [], note: null, quantity: 1, stage: 'QUEUED', stageChangedAt: null, dueAt: '2026-12-30T12:30:00Z', allergens: [], containsHaram: [], isHalal: true, guestName: null, orderId: 'a', orderedAt: '2026-12-30T12:10:00Z', roundNumber: null, orderNote: null, productId: null, otherHalfProductId: null, nextStage: null, backStage: null, ...o })
const choice = (o: Partial<Schemas['KitchenItem']['choices'][number]>) => ({ name: 'Olives', nameAr: null, portion: 'WHOLE' as const, intensity: 'NORMAL' as const, isRemoval: false, key: null, ...o })

it('dishes of one order are one ticket, in the order they came', () => {
  const t = ticketsFromServer([dish({ orderId: 'a' }), dish({ id: 'd2', orderId: 'b', orderNumber: '1043', tableNumber: '7', fulfilment: 'DINE_IN', guestName: 'Karim' }), dish({ id: 'd3', orderId: 'a', stage: 'READY' })])
  expect(t.map((o) => [o.number, o.lines.map((l) => l.id), o.status])).toEqual([[1042, ['d1', 'd3'], 'PREPARING'], [1043, ['d2'], 'PREPARING']])
  expect([t[1]?.tableNumber, t[1]?.lines[0]?.guestName]).toEqual(['7', 'Karim'])
})
it('the cook sees crust, halves and what to leave out, also when an ingredient has left the kitchen', () => {
  learnIngredients([{ key: 'thin-test', name: 'Thin', nameAr: null, kind: 'crust', dietaryTags: [], allergens: [] }, { key: 'olives-test', name: 'Olives', nameAr: null, kind: 'vegetable', dietaryTags: [], allergens: [] }])
  const l = ticketsFromServer([dish({ choices: [choice({ key: 'thin-test', name: 'Thin' }), choice({ key: 'olives-test', portion: 'LEFT', intensity: 'EXTRA' }), choice({ key: null, name: 'Old cheese' }), choice({ name: 'Onion', nameAr: 'بصل', isRemoval: true })] })])[0]?.lines[0]
  expect(l?.pick.crust).toBe('thin-test')
  expect(l?.pick.choices).toEqual([{ key: 'olives-test', portion: 'LEFT', intensity: 'EXTRA' }, { key: 'named:Old cheese', portion: 'WHOLE', intensity: 'NORMAL' }])
  expect(l?.removed).toEqual([['Onion', 'بصل']])
})
it('the server says where a dish goes next', () => {
  const w = seedWorld(NOW), next = (nextStage: Schemas['KitchenItem']['nextStage']) => { const l = ticketsFromServer([dish({ nextStage: nextStage ?? null })])[0]?.lines[0]; return l && nextStages(w, l).on }
  expect([next('OVEN'), next(null)]).toEqual(['OVEN', undefined])
})
it('cash is no payment under way, a transfer is', () => {
  const order = (paymentMethod: Schemas['Order']['paymentMethod'], paymentStatus: Schemas['Order']['paymentStatus']) => orderFromServer({
    order: { id: 'o', orderNumber: '7', status: 'PENDING', fulfilment: 'DELIVERY', items: [], totals: { subtotalMinor: 1, discountMinor: 0, deliveryFeeMinor: 0, serviceChargeMinor: 0, taxMinor: 0, taxIncludedMinor: 0, tipMinor: 0, totalMinor: 1, currency: 'USD' }, tracking: { stage: null, stageStartedAt: null, stageExpectedSec: null, etaAt: null, rider: null, handoverCode: null }, timeline: [], canCancel: true, createdAt: '2026-12-30T12:00:00Z', branchId: 'b', branchName: 'Beirut', branchNameAr: null, tableNumber: null, roundNumber: null, paymentMethod, paymentStatus, rejectReason: null },
    source: 'WEB', tableNumber: null, contactName: 'Lina', contactPhone: null, deliveryAddress: null, payments: [], version: 3, history: [], scheduledFor: null, dueAt: '2026-12-30T12:20:00Z', note: null, delivery: null,
  }, 20)
  expect(order('CASH_ON_DELIVERY', 'PENDING').payment.status).toBe('UNPAID')
  expect(order('WHISH_QR', 'REQUIRES_ACTION').payment.status).toBe('PENDING')
  expect(order('WHISH', 'PARTIALLY_REFUNDED').payment.status).toBe('CAPTURED')
  expect([order('WHISH', 'CAPTURED').version, order('WHISH', 'CAPTURED').dueAt]).toEqual([3, Date.parse('2026-12-30T12:20:00Z')])
})
