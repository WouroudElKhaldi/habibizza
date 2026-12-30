import { describe, expect, it } from 'vitest'
import { drawerExpected } from '@hbz/fixtures'
import { dayStarts, drawerFromServer, paymentFromServer, refundFromServer, reportFromServer } from '../../apps/dashboard/src/office/money-from-server'

const at = '2026-12-30T10:00:00.000Z', id = '00000000-0000-7000-8000-000000000001'
const payment = { id, status: 'PARTIALLY_REFUNDED', method: 'CASH_AT_TABLE', amountMinor: 2300, currency: 'USD', branchId: id, label: '#1042', createdAt: at, capturedAt: at, tipMinor: 300, refundedMinor: 500, refundableMinor: 1200, toSendBack: null, tendered: { USD: '2000', LBP: '300000' }, takenBy: { id, fullName: 'Rami' } } as const

describe('money of the server on the screen', () => {
  it('takes the tip out of the sum, and keeps what the server says is left', () => {
    expect(paymentFromServer(payment)).toMatchObject({ amountMinor: 2000, tipMinor: 300, refundedMinor: 500, leftMinor: 1200, status: 'CAPTURED', label: 'Order 1042', by: 'Rami', tendered: { USD: 2000, LBP: 300000 } })
  })
  it('does not show a payment that failed or waits as paid', () => {
    expect(paymentFromServer({ ...payment, status: 'CANCELLED' }).status).toBe('FAILED')
    expect(paymentFromServer({ ...payment, status: 'REQUIRES_ACTION' }).status).toBe('PENDING')
  })
  it('a refund the system started has nobody who asked', () => {
    const r = refundFromServer({ id, amountMinor: 500, status: 'PROCESSING', reason: 'late', paymentId: id, branchId: id, method: 'WHISH', label: 'Table 7', currency: 'USD', createdAt: at, completedAt: null, requestedBy: null, decidedBy: null, reference: null, byHand: true })
    expect(r).toMatchObject({ requestedBy: '', byHand: true, label: 'Table 7', status: 'PROCESSING' })
  })
  it('an open drawer does not tell its sum to who counts it', () => {
    const open = { id, openedAt: at, closedAt: null, openingFloat: { USD: '5000' }, expectedCash: null, countedCash: null }
    expect(drawerFromServer(open, id).expected).toBeNull()
    expect(drawerExpected(drawerFromServer({ ...open, expectedCash: { USD: '-200', LBP: '1000' } }, id))).toEqual({ USD: -200, LBP: 1000 })
  })
})

describe('reports of the server', () => {
  const columns = ['date', 'salesMinor', 'tipsMinor', 'refundedMinor', 'orders', 'averageMinor', 'minutesToReady'], none = { report: 'x', currency: 'USD', columns: [], rows: [] }
  const sales = { report: 'sales', currency: 'USD', columns, rows: [['2026-12-28', 0, 0, 0, 0, 0, null], ['2026-12-29', 3000, 100, 0, 3, 1000, 20], ['2026-12-30', 1000, 0, 200, 1, 2000, 12]] }
  it('adds the days up, and a busy day weighs more', () => {
    expect(reportFromServer(7, sales, none, none)).toMatchObject({ sales: 4000, tips: 100, refunds: 200, orders: 4, average: 1250, minutes: 18 })
  })
  it('today is the last day, the bars keep all days', () => {
    const r = reportFromServer(1, sales, none, none)
    expect(r).toMatchObject({ sales: 1000, orders: 1, average: 2000, minutes: 12 })
    expect(r.byDay.map((d) => d.minor)).toEqual([0, 3000, 1000])
  })
  it('a day without orders has no average and no minutes', () => { expect(reportFromServer(1, { ...sales, rows: sales.rows.slice(0, 1) }, none, none)).toMatchObject({ average: 0, minutes: null }) })
  it('a day begins at midnight in Lebanon, in winter, in summer and when the clocks change', () => {
    expect(dayStarts('2026-12-30')).toBe('2026-12-29T22:00:00.000Z')
    expect(dayStarts('2026-07-01')).toBe('2026-06-30T21:00:00.000Z')
    expect(dayStarts('2026-03-29')).toBe('2026-03-28T22:00:00.000Z')
  })
})
