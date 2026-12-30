import { expect, it } from 'vitest'
import type { Schemas } from '@hbz/contracts'
import { billOf } from '@hbz/fixtures'
import { callFromServer, partyFromServer, phoneOut } from '../../apps/dashboard/src/office/tables-from-server'
import { blank, NOW } from './help'

const sums = { subtotalMinor: 3000, discountMinor: 0, deliveryFeeMinor: 0, serviceChargeMinor: 0, taxMinor: 0, taxIncludedMinor: 0, tipMinor: 0, totalMinor: 1800, currency: 'USD' }, time = (min: number) => new Date(NOW + min * 60_000).toISOString()
const line = (id: string, lineTotalMinor: number, guestId: string | null): Schemas['OrderLine'] => ({ id, productName: 'Diavola', productNameAr: 'ديافولا', variantName: 'Medium', variantNameAr: null, choices: [], choicesAr: [], quantity: 1, unitPriceMinor: lineTotalMinor, lineTotalMinor, guestName: 'Omar', guestId, kitchenStage: 'READY', allergens: [], containsHaram: [], removed: [], removedAr: [], isHalal: true })
const item = (orderItemId: string, lineTotalMinor: number) => ({ orderItemId, name: 'Diavola', nameAr: null, variantName: 'Medium', variantNameAr: null, guestId: 'g1', guestName: 'Omar', lineTotalMinor, coveredMinor: 0, paidMinor: 0 })
const part = (id: string, o: Partial<Schemas['BillShare']>): Schemas['BillShare'] => ({ id, label: 'Omar', mode: 'BY_ITEM', status: 'LOCKED', amountMinor: 500, tipMinor: 0, refundedMinor: 0, items: [], guestId: 'g1', method: null, expiresAt: time(5), ...o })
const party = (shares: Schemas['BillShare'][] = []): Schemas['TableSession'] => ({
  id: 's', tableId: 't', tableNumber: '7', branchId: 'b', branchName: 'Beirut', branchNameAr: null, status: 'BILLING', joinCode: '4821', approved: true, openedAt: time(-30), closedAt: null, cart: null, guests: [{ id: 'g1', displayName: 'Omar', colorIndex: 2, isMe: false, byStaff: true }],
  rounds: [{ id: 'o', orderNumber: '12', status: 'READY', fulfilment: 'DINE_IN', items: [line('paid', 1800, 'g1'), line('gift', 1200, null)], totals: { ...sums, adjustmentsMinor: 1200 }, tracking: { stage: 'READY', stageStartedAt: null, stageExpectedSec: null, etaAt: null, rider: null, handoverCode: null }, timeline: [], canCancel: false, createdAt: time(-20), branchId: 'b', branchName: 'Beirut', branchNameAr: null, tableNumber: '7', roundNumber: 2, paymentMethod: null, paymentStatus: null, rejectReason: null }],
  bill: { currency: 'USD', items: [item('paid', 1800), item('gift', 0)], totals: sums, adjustmentsMinor: 1200, paidMinor: 0, reservedMinor: 0, remainingMinor: 1800, shares },
})

it('the bill of the server counts, not our own sums', () => {
  const { session, orders } = partyFromServer(party(), NOW), w = { ...blank(), sessions: { s: session }, orders }
  expect(billOf(w, 's')).toMatchObject({ dueMinor: 1800, remainingMinor: 1800, adjustedMinor: 1200 })
  expect(orders[0]).toMatchObject({ number: 12, round: 2, sessionId: 's', tableNumber: '7' })
  expect(orders[0]?.lines.map((l) => [l.guestId, l.gift, l.totalMinor])).toEqual([['g1', undefined, 1800], [undefined, true, 0]])
  expect(session).toMatchObject({ status: 'OPEN', code: '4821', openedAt: NOW - 30 * 60_000, guests: [{ id: 'g1', name: 'Omar', color: 2, byStaff: true }] })
})
it('a part whose time is over is gone, unless it is paid or Whish works on it', () => {
  const { session, payments } = partyFromServer(party([part('now', {}), part('late', { expiresAt: time(-1) }), part('whish', { expiresAt: time(-1), method: 'WHISH' }), part('paid', { status: 'PAID', expiresAt: time(-1), method: 'WHISH_QR', tipMinor: 50 }), part('off', { status: 'CANCELLED' })]), NOW)
  expect(session.shares.map((s) => [s.id, s.status])).toEqual([['now', 'LOCKED'], ['whish', 'LOCKED'], ['paid', 'PAID']])
  expect(payments).toMatchObject([{ id: 'paid', sessionId: 's', method: 'WHISH_QR', amountMinor: 500, tipMinor: 50, status: 'CAPTURED' }])
})
it('a call says who, what for and what they typed', () => {
  expect(callFromServer({ id: 'c', sessionId: 's', tableNumber: '7', type: 'CALL_WAITER', status: 'OPEN', createdAt: time(0), shareId: null, note: 'A chair for the baby', guestName: null })).toEqual({ id: 'c', sessionId: 's', tableNumber: '7', guestName: '', kind: 'WAITER', at: NOW, note: 'A chair for the baby' })
})
it('a phone number as people say it gets its country', () => {
  expect(['81 877 217', '03/123456', '+33 6 12 34 56 78', '00961 81877217', ''].map(phoneOut)).toEqual(['+96181877217', '+9613123456', '+33612345678', '+96181877217', ''])
})
