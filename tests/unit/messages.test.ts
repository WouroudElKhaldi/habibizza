import { expect, test } from 'vitest'
import type { Order, OrderStatus } from '@hbz/fixtures'
import { messagesOf } from '../../apps/mobile/src/me/messages'
import { evening, must } from './help'

const any = must(evening().orders[0])
const order = (steps: (OrderStatus | [OrderStatus, string])[], o: Partial<Order> = {}): Order => ({ ...any, id: 'o1', number: 1042, fulfilment: 'DELIVERY', ...o, history: steps.map((x, at) => ({ status: Array.isArray(x) ? x[0] : x, at, by: Array.isArray(x) ? x[1] : 'Habibizza' })) })
const titles = (o: Order, place = '') => messagesOf([o], () => place).map((m) => m.title[0])
const way: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED']

test('a delivery: made, on the way, there; the newest first', () => expect(titles(order(way))).toEqual(['Enjoy your meal', 'Your order is on the way', 'We are making your order']))
test('a pickup is told when it is ready, and where', () => {
  const [m] = messagesOf([order(['CONFIRMED', 'READY'], { fulfilment: 'PICKUP' })], () => 'Hamra')
  expect(m).toMatchObject({ orderId: 'o1', body: ['Order #1042 is waiting for you in Hamra.', 'الطلب رقم 1042 بانتظارك في Hamra.'] })
  expect(messagesOf([order(['READY'], { fulfilment: 'PICKUP' })], () => '')[0]?.body[0]).toBe('Order #1042 is waiting for you.')
})
test('who cancelled it themselves is not told, everybody else is', () => { expect(titles(order([['CANCELLED', 'Guest']]))).toEqual([]); expect(titles(order([['CANCELLED', 'Maya']]))).toEqual(['Your order was cancelled']) })
test('at a table the waiter tells', () => expect(titles(order(way, { fulfilment: 'DINE_IN' }))).toEqual([]))
