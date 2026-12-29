import { describe, expect, it } from 'vitest'
import { CUTS, LATE_CAP, canCancel, clock, poseOf, printsTicket, progressAt, showStages, slowest, stageOf, viewOf, type TrackedOrder } from './timeline'

const T = 1_800_000_000_000
const order = (p: Partial<TrackedOrder> = {}): TrackedOrder => ({ status: 'PREPARING', fulfilment: 'DELIVERY', createdAt: T, stageStartedAt: T, stageExpectedSec: 100, lines: [{ stage: 'OVEN' }], ...p })

describe('stage', () => {
  it('is the slowest dish, without voided ones', () => {
    expect(slowest([{ stage: 'READY' }, { stage: 'OVEN' }])).toBe('OVEN')
    expect(slowest([{ stage: 'QUEUED', voided: true }, { stage: 'SLICE' }])).toBe('SLICE')
    expect(slowest([])).toBe('QUEUED')
  })
  it.each([
    ['CONFIRMED', 'DELIVERY', 'QUEUED', 'PREP'], ['PREPARING', 'DELIVERY', 'QUEUED', 'PREP'], ['PREPARING', 'DELIVERY', 'OVEN', 'OVEN'],
    ['PREPARING', 'DELIVERY', 'SLICE', 'SLICE'], ['PREPARING', 'DELIVERY', 'PACK', 'BOX'], ['READY', 'DELIVERY', 'READY', 'BOX'],
    ['OUT_FOR_DELIVERY', 'DELIVERY', 'READY', 'RIDE'], ['DELIVERED', 'DELIVERY', 'SERVED', 'DONE'], ['READY', 'PICKUP', 'READY', 'DONE'],
    ['READY', 'DINE_IN', 'READY', 'RIDE'], ['PREPARING', 'DINE_IN', 'SERVED', 'DONE'], ['READY', 'DINE_IN', 'SERVED', 'DONE'],
  ] as const)('%s %s %s shows %s', (status, fulfilment, stage, want) => {
    expect(stageOf(order({ status, fulfilment, lines: [{ stage }] }))).toBe(want)
  })
  it.each(['PENDING', 'REJECTED', 'CANCELLED', 'REFUNDED', 'PAYMENT_FAILED'] as const)('%s is a still page', (status) => {
    expect(viewOf(order({ status }), T)).toEqual({ kind: 'still', status })
  })
})

describe('progress', () => {
  it('follows real time', () => expect(viewOf(order(), T + 50_000)).toMatchObject({ stage: 'OVEN', progress: 0.5, late: false, remainingSec: 50 }))
  it('late: stops at 95 % and is never finished', () => {
    expect(viewOf(order(), T + 101_000)).toMatchObject({ late: true, remainingSec: 0 })
    expect(progressAt(T, 100, T + 1e9)).toBeLessThanOrEqual(LATE_CAP)
    expect(progressAt(T, 100, T + 1e9)).toBeCloseTo(LATE_CAP)
  })
  it('never goes backwards', () => {
    let last = -1
    for (let s = 0; s < 400; s++) { const p = progressAt(T, 100, T + s * 1000); expect(p).toBeGreaterThanOrEqual(last); last = p }
  })
  it('survives a clock that is behind and a missing estimate', () => {
    expect(progressAt(T, 100, T - 9999)).toBe(0)
    expect(progressAt(T, 0, T)).toBeLessThanOrEqual(LATE_CAP)
    expect(viewOf(order({ stageExpectedSec: 0 }), T)).toMatchObject({ late: false, remainingSec: 0 })
  })
  it('boxed and waiting for the rider is complete, not late', () => expect(viewOf(order({ status: 'READY', lines: [{ stage: 'READY' }] }), T + 1e7)).toMatchObject({ stage: 'BOX', progress: 1, late: false }))
})

describe('pose', () => {
  it('opened late: everything before the stage is already done', () => {
    expect(poseOf('RIDE', 0)).toEqual({ build: 0.85, bake: 1, turns: 2, cuts: CUTS, packed: 1, moved: 1, sealed: 0 })
    expect(poseOf('OVEN', 0)).toMatchObject({ build: 0.85, bake: 0, cuts: 0, packed: 0 })
  })
  it('bake and cuts never undo themselves along the show', () => {
    let bake = 0, cuts = 0
    for (const s of showStages) for (let p = 0; p <= 1; p += 0.05) { const q = poseOf(s, p); expect(q.bake).toBeGreaterThanOrEqual(bake); expect(q.cuts).toBeGreaterThanOrEqual(cuts); bake = q.bake; cuts = q.cuts }
  })
  it('makes all five cuts before a late stage stops', () => expect(poseOf('SLICE', LATE_CAP).cuts).toBe(CUTS))
})

describe('ticket and cancel', () => {
  it('prints only for a fresh order or one that was just accepted, never at a table', () => {
    const o = order({ status: 'CONFIRMED', lines: [{ stage: 'QUEUED' }] })
    expect(printsTicket(o, T + 1000, false)).toBe(true)
    expect(printsTicket(o, T + 60_000, false)).toBe(false)
    expect(printsTicket(o, T + 60_000, true)).toBe(true)
    expect(printsTicket({ ...o, fulfilment: 'DINE_IN' }, T, true)).toBe(false)
    expect(printsTicket({ ...o, status: 'PENDING' }, T, false)).toBe(false)
  })
  it('cancel follows BR-32', () => {
    expect(canCancel(order({ status: 'PENDING' }))).toBe(true)
    expect(canCancel(order({ status: 'CONFIRMED', lines: [{ stage: 'QUEUED' }] }))).toBe(true)
    expect(canCancel(order({ status: 'CONFIRMED' }))).toBe(false)
    expect(canCancel(order())).toBe(false)
  })
  it('shows a clock', () => expect([clock(0), clock(9), clock(75)]).toEqual(['0:00', '0:09', '1:15']))
})
