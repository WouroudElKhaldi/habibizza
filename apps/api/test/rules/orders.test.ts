import { describe, expect, it } from 'vitest'
import { nextStages, transitions } from '../../../../packages/fixtures/src/world.ts'
import { emptyWorld } from '../../../../packages/fixtures/src/seed.ts'
import { DomainError } from '../../src/errors.ts'
import { FulfilmentType, KitchenStage, OrderStatus } from '../../src/generated/prisma/enums.ts'
import { dishSteps, followDishes, moveDish, paths, slowestStage, transition, type Actor, type Dish, type How, type OrderFacts } from '../../src/modules/orders/orders.rules.ts'
import { dice } from './random.ts'

const now = new Date('2027-01-10T19:00:00Z'), ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000)
const dish = (stage: KitchenStage = 'QUEUED', more: Partial<Dish> = {}): Dish => ({ stage, stageChangedAt: ago(1), baked: true, voided: false, ...more })
const order = (status: OrderStatus, more: Partial<OrderFacts> = {}): OrderFacts => ({
  status, statusSince: ago(1), fulfilment: 'DELIVERY', paymentMethod: 'CASH_ON_DELIVERY', totalMinor: 2000n, capturedMinor: 0n, refundedMinor: 0n, needsAnswer: true, answerBy: ago(-9), riderUserId: 'rider', dishes: [dish()], ...more,
})
const customer: Actor = { type: 'CUSTOMER' }, system: Actor = { type: 'SYSTEM' }
const staff = (...permissions: string[]): Actor => ({ type: 'STAFF', userId: 'somebody', permissions: new Set(permissions) })
const rider: Actor = { type: 'STAFF', userId: 'rider', permissions: new Set(['deliveries.progress']) }, otherRider: Actor = { ...rider, userId: 'another' }
const code = (f: () => void) => { try { f(); return 'ok' } catch (e) { if (e instanceof DomainError) return e.code; throw e } }
const change = (o: OrderFacts, to: OrderStatus, by: Actor, how: How = { reason: 'because' }) => code(() => transition(o, to, by, now, how))
const all = Object.values(OrderStatus)

describe('every pair of states', () => {
  // Written out by hand from docs/04-architecture/order-lifecycle.md, not taken from the code.
  const allowed = 'PENDING>CONFIRMED PENDING>REJECTED PENDING>CANCELLED PENDING>PAYMENT_FAILED PAYMENT_FAILED>PENDING PAYMENT_FAILED>CANCELLED CONFIRMED>PREPARING CONFIRMED>CANCELLED PREPARING>READY PREPARING>CANCELLED READY>OUT_FOR_DELIVERY READY>PREPARING READY>DELIVERED READY>CANCELLED OUT_FOR_DELIVERY>DELIVERED OUT_FOR_DELIVERY>CANCELLED REJECTED>REFUNDED CANCELLED>REFUNDED DELIVERED>REFUNDED'.split(' ')
  const everybody = [customer, system, rider, staff('orders.accept', 'orders.progress', 'orders.cancel', 'orders.adjust', 'kitchen.progress', 'tables.serve')]
  // Facts under which one of them must succeed.
  const facts = Object.values(FulfilmentType).flatMap((fulfilment) => [[dish()], [dish('OVEN')], [dish('SERVED')]].flatMap((dishes) => [0n, 2000n].map((refundedMinor) => ({ fulfilment, dishes, capturedMinor: 2000n, refundedMinor, needsAnswer: false, statusSince: ago(20) }))))

  it.each(all.flatMap((from) => all.map((to) => [from, to] as const)))('%s to %s', (from, to) => {
    const answers = everybody.flatMap((by) => facts.map((f) => change(order(from, f), to, by, { reason: 'x', codeOk: true })))
    if (allowed.includes(`${from}>${to}`)) expect(answers).toContain('ok')
    else expect(new Set(answers)).toEqual(new Set(['ORDER_STATE_INVALID']))
  })
  it('the screens know the same pairs', () => {
    const sorted = (t: Record<string, readonly string[]>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [...v].sort()]))
    expect(sorted(paths)).toEqual(sorted(transitions))
  })
})

describe('who and when', () => {
  type Case = [what: string, o: OrderFacts, to: OrderStatus, by: Actor, answer: string, how?: How]
  const ready = [dish('READY')], done = [dish('SERVED')]
  it.each<Case>([
    ['staff accept', order('PENDING'), 'CONFIRMED', staff('orders.accept'), 'ok'],
    ['a customer cannot accept', order('PENDING'), 'CONFIRMED', customer, 'FORBIDDEN'],
    ['a cook cannot accept', order('PENDING'), 'CONFIRMED', staff('kitchen.progress'), 'FORBIDDEN'],
    ['nothing accepts itself', order('PENDING'), 'CONFIRMED', system, 'ORDER_STATE_INVALID'],
    ['a round of an approved party does', order('PENDING', { fulfilment: 'DINE_IN', paymentMethod: null, needsAnswer: false }), 'CONFIRMED', system, 'ok'],
    ...(['WHISH', 'WHISH_QR', 'ONLINE_CARD'] as const).flatMap((paymentMethod): Case[] => [
      [`${paymentMethod}: not before it is paid`, order('PENDING', { paymentMethod }), 'CONFIRMED', staff('orders.accept'), 'ORDER_STATE_INVALID'],
      [`${paymentMethod}: one cent is missing`, order('PENDING', { paymentMethod, capturedMinor: 1999n }), 'CONFIRMED', staff('orders.accept'), 'ORDER_STATE_INVALID'],
      [`${paymentMethod}: paid`, order('PENDING', { paymentMethod, capturedMinor: 2000n }), 'CONFIRMED', staff('orders.accept'), 'ok'],
    ]),
    ['no answer yet', order('PENDING'), 'REJECTED', system, 'ORDER_STATE_INVALID'],
    ['no answer in time', order('PENDING', { answerBy: now }), 'REJECTED', system, 'ok'],
    ['never rejected by itself', order('PENDING', { answerBy: null }), 'REJECTED', system, 'ORDER_STATE_INVALID'],
    ['only the system says that a payment failed', order('PENDING'), 'PAYMENT_FAILED', staff('orders.accept', 'payments.take'), 'FORBIDDEN'],
    ['a customer tries to pay again', order('PAYMENT_FAILED'), 'PENDING', customer, 'ok'],
    ['14 minutes to pay again', order('PAYMENT_FAILED', { statusSince: ago(14) }), 'CANCELLED', system, 'ORDER_STATE_INVALID'],
    ['15 minutes', order('PAYMENT_FAILED', { statusSince: ago(15) }), 'CANCELLED', system, 'ok'],

    ['a customer cancels before the answer', order('PENDING'), 'CANCELLED', customer, 'ok', {}],
    ['a customer cancels before the oven', order('CONFIRMED'), 'CANCELLED', customer, 'ok', {}],
    ['not once a dish has started', order('CONFIRMED', { dishes: [dish(), dish('OVEN')] }), 'CANCELLED', customer, 'ORDER_NOT_CANCELLABLE'],
    ['a dish that was taken off does not count', order('CONFIRMED', { dishes: [dish(), dish('OVEN', { voided: true })] }), 'CANCELLED', customer, 'ok'],
    ['not in the kitchen', order('PREPARING'), 'CANCELLED', customer, 'ORDER_NOT_CANCELLABLE'],
    ['staff cancel with a reason', order('PREPARING'), 'CANCELLED', staff('orders.cancel'), 'ok'],
    ['and not without', order('PREPARING'), 'CANCELLED', staff('orders.cancel'), 'VALIDATION_FAILED', { reason: '  ' }],
    ['accepting is not cancelling', order('PREPARING'), 'CANCELLED', staff('orders.accept'), 'FORBIDDEN'],
    ['the system does not cancel food', order('PREPARING'), 'CANCELLED', system, 'ORDER_STATE_INVALID'],
    ['unless every dish was taken off', order('PREPARING', { dishes: [dish('OVEN', { voided: true })] }), 'CANCELLED', system, 'ok'],
    ['a party left before a waiter came', order('PENDING', { fulfilment: 'DINE_IN' }), 'CANCELLED', system, 'ok'],
    ['nobody opened the door', order('OUT_FOR_DELIVERY'), 'CANCELLED', rider, 'ok'],
    ['another rider cannot say that', order('OUT_FOR_DELIVERY'), 'CANCELLED', otherRider, 'FORBIDDEN'],
    ['a rider cannot cancel before the ride', order('READY'), 'CANCELLED', rider, 'FORBIDDEN'],

    ['nothing is in the oven', order('CONFIRMED'), 'PREPARING', system, 'ORDER_STATE_INVALID'],
    ['one dish is', order('CONFIRMED', { dishes: [dish(), dish('OVEN')] }), 'PREPARING', system, 'ok'],
    ['one dish is still on the way', order('PREPARING', { dishes: [dish('READY'), dish('PACK')] }), 'READY', system, 'ORDER_STATE_INVALID'],
    ['all dishes are ready', order('PREPARING', { dishes: [dish('READY'), dish('SERVED')] }), 'READY', system, 'ok'],
    ['no dish went back', order('READY', { dishes: ready }), 'PREPARING', system, 'ORDER_STATE_INVALID'],
    ['a dish went back', order('READY', { dishes: [dish('PACK')] }), 'PREPARING', system, 'ok'],
    ['nobody sends an order back by hand', order('READY', { dishes: [dish('PACK')] }), 'PREPARING', staff('orders.progress', 'kitchen.progress'), 'FORBIDDEN'],
    ['not after the rider left', order('OUT_FOR_DELIVERY', { dishes: [dish('PACK')] }), 'PREPARING', system, 'ORDER_STATE_INVALID'],

    ['the rider takes it', order('READY', { dishes: ready }), 'OUT_FOR_DELIVERY', rider, 'ok'],
    ['another rider does not', order('READY', { dishes: ready }), 'OUT_FOR_DELIVERY', otherRider, 'FORBIDDEN'],
    ['nobody rides with a pickup', order('READY', { fulfilment: 'PICKUP' }), 'OUT_FOR_DELIVERY', staff('orders.progress'), 'ORDER_STATE_INVALID'],
    ['a delivery is not collected', order('READY', { dishes: ready }), 'DELIVERED', staff('orders.progress'), 'ORDER_STATE_INVALID'],
    ['wrong code at the door', order('OUT_FOR_DELIVERY'), 'DELIVERED', rider, 'HANDOVER_CODE_INVALID', { codeOk: false }],
    ['right code', order('OUT_FOR_DELIVERY'), 'DELIVERED', rider, 'ok', { codeOk: true }],
    ['right code, wrong rider', order('OUT_FOR_DELIVERY'), 'DELIVERED', otherRider, 'FORBIDDEN', { codeOk: true }],
    ['collected and paid', order('READY', { fulfilment: 'PICKUP', capturedMinor: 2000n }), 'DELIVERED', staff('orders.progress'), 'ok'],
    ['collected and not paid', order('READY', { fulfilment: 'PICKUP' }), 'DELIVERED', staff('orders.progress'), 'BILL_NOT_SETTLED'],
    ['a waiter brings it, paid at the end', order('READY', { fulfilment: 'DINE_IN' }), 'DELIVERED', staff('tables.serve'), 'ok'],
    ['a waiter does not hand out pickups', order('READY', { fulfilment: 'PICKUP', capturedMinor: 2000n }), 'DELIVERED', staff('tables.serve'), 'FORBIDDEN'],
    ['every dish is on the table', order('READY', { fulfilment: 'DINE_IN', dishes: done }), 'DELIVERED', system, 'ok'],
    ['one is not', order('READY', { fulfilment: 'DINE_IN', dishes: [...done, ...ready] }), 'DELIVERED', system, 'ORDER_STATE_INVALID'],

    ['all money went back', order('CANCELLED', { capturedMinor: 2000n, refundedMinor: 2000n }), 'REFUNDED', system, 'ok'],
    ['a part went back', order('DELIVERED', { capturedMinor: 2000n, refundedMinor: 1999n }), 'REFUNDED', system, 'ORDER_STATE_INVALID'],
    ['nothing was ever paid', order('CANCELLED'), 'REFUNDED', system, 'ORDER_STATE_INVALID'],
    ['nobody writes that by hand', order('CANCELLED', { capturedMinor: 2000n, refundedMinor: 2000n }), 'REFUNDED', staff('refunds.approve'), 'FORBIDDEN'],
  ])('%s', (_, o, to, by, answer, how) => { expect(change(o, to, by, how)).toBe(answer) })
})

describe('dishes', () => {
  const cook = staff('kitchen.progress'), waiter = staff('tables.serve')
  const step = (d: Dish, to: KitchenStage, by = cook, status: OrderStatus = 'PREPARING', fulfilment: FulfilmentType = 'DINE_IN') => code(() => moveDish({ status, fulfilment }, d, to, by, now))

  it('every pair of stages: one step on, or one back', () => {
    const list = Object.values(KitchenStage)
    for (const baked of [true, false]) {
      const path = baked ? list : (['QUEUED', 'READY', 'SERVED'] as const)
      for (const from of path) for (const to of list) expect(step(dish(from, { baked }), to), `${from} to ${to}, baked ${baked}`).toBe(Math.abs(path.findIndex((s) => s === to) - path.findIndex((s) => s === from)) === 1 && path.some((s) => s === to) ? 'ok' : 'ORDER_STATE_INVALID')
    }
  })
  it('back only for 5 minutes', () => {
    expect(step(dish('OVEN', { stageChangedAt: ago(4.99) }), 'QUEUED')).toBe('ok')
    expect(step(dish('OVEN', { stageChangedAt: ago(5) }), 'QUEUED')).toBe('ORDER_STATE_INVALID')
  })
  it('who, and in which order', () => {
    expect(step(dish('READY'), 'SERVED', waiter)).toBe('ok')
    expect(step(dish('PACK'), 'READY', waiter)).toBe('FORBIDDEN')
    expect(step(dish('READY'), 'SERVED', customer)).toBe('FORBIDDEN')
    expect(step(dish('READY'), 'SERVED', cook, 'PREPARING', 'PICKUP')).toBe('ORDER_STATE_INVALID')
    expect(step(dish('OVEN', { voided: true }), 'SLICE')).toBe('ORDER_STATE_INVALID')
    for (const status of all) expect(step(dish(), 'OVEN', cook, status)).toBe(['CONFIRMED', 'PREPARING', 'READY'].includes(status) ? 'ok' : 'ORDER_STATE_INVALID')
  })
  it('the screens offer the same steps', () => {
    const w = emptyWorld(), pizza = w.products.find((p) => p.base.crust), drink = w.products.find((p) => !p.base.crust)
    for (const p of [pizza, drink]) for (const stage of p?.base.crust ? Object.values(KitchenStage) : (['QUEUED', 'READY', 'SERVED'] as const)) for (const minutes of [1, 6]) {
      const line = { stage, stageAt: ago(minutes).getTime(), pick: { productId: p?.id } } as Parameters<typeof nextStages>[1]
      expect(dishSteps({ fulfilment: 'DINE_IN' }, dish(stage, { baked: !!p?.base.crust, stageChangedAt: ago(minutes) }), now)).toEqual(JSON.parse(JSON.stringify(nextStages(w, line, now.getTime()))))
    }
  })
  it('10,000 random evenings: whatever the kitchen does, the order follows and never gets stuck', () => {
    const d = dice(7), wrong: string[] = []
    let ended = 0
    for (let n = 0; n < 10_000; n++) {
      let o = order('CONFIRMED', { fulfilment: d.one(Object.values(FulfilmentType)), dishes: Array.from({ length: d.int(1, 4) }, () => dish('QUEUED', { baked: d.yes(0.7) })) })
      // After 30 free moves the kitchen only works on, so every order has to come to an end.
      for (let k = 0; k < 400 && ['CONFIRMED', 'PREPARING', 'READY'].includes(o.status); k++) {
        const i = d.int(0, o.dishes.length - 1), chosen = o.dishes[i]
        if (!chosen || chosen.voided) continue
        const { on, back } = dishSteps(o, chosen, now), to = k < 30 && back && d.yes(0.15) ? back : on, off = k < 30 && d.yes(0.03)
        if (!off && !to) continue
        if (!off && to) moveDish(o, chosen, to, cook, now)
        o = { ...o, dishes: o.dishes.map((x, j) => (j === i ? (off ? { ...x, voided: true } : { ...x, stage: to ?? x.stage }) : x)) }
        for (const status of followDishes(o)) { transition(o, status, system, now, { reason: 'dishes' }); o = { ...o, status } }
        const s = slowestStage(o)
        const right = s === undefined ? o.status === 'CANCELLED' : (o.status === 'READY' || o.status === 'DELIVERED') === (s === 'READY' || s === 'SERVED')
        if (!right || followDishes(o).length) wrong.push(`${n}: ${o.status}, slowest dish ${s}`)
      }
      if (['READY', 'DELIVERED', 'CANCELLED'].includes(o.status)) ended++
    }
    expect(wrong).toEqual([])
    expect(ended).toBe(10_000)
  })
})
