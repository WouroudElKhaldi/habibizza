import { expect, test } from 'vitest'
import { halalFor, visibleProducts, type Order, type World } from '@hbz/fixtures'
import { dishesForYou } from '../../apps/mobile/src/menu/forYou'
import { evening, line, must, productId } from './help'

const w = evening(), menu = visibleProducts(w), any = must(w.orders.find((o) => o.status === 'DELIVERED' && o.lines.length > 0))
/** An order of these dishes, `day` days after the first. */
const had = (day: number, slugs: string[], o: Partial<Order> = {}): Order => ({ ...any, id: `o${day}`, createdAt: day, lines: slugs.map((x) => ({ ...must(any.lines[0]), ...line(w, x), halal: true, voided: false })), ...o })
const slugs = (orders: Order[]) => dishesForYou(menu, orders).map((p) => p.slug)

test('nobody without a delivered order gets dishes', () => { expect(slugs([])).toEqual([]); expect(slugs([had(1, ['margherita'], { status: 'CANCELLED' })])).toEqual([]) })
test('what they had most often is first, then the latest, then the same categories', () => {
  const list = dishesForYou(menu, [had(1, ['margherita', 'funghi']), had(2, ['funghi']), had(3, ['shish-taouk-toum'])]), rest = list.slice(3)
  expect(list.slice(0, 3).map((p) => p.slug)).toEqual(['funghi', 'shish-taouk-toum', 'margherita'])
  const liked = new Set(list.slice(0, 3).map((p) => p.category))
  expect(rest.length).toBeGreaterThan(0)
  expect(rest.every((p) => liked.has(p.category))).toBe(true)
  expect(new Set(list).size).toBe(list.length)
})
test('the same dish twice in one order counts once, and one taken off the order does not count', () => {
  expect(slugs([had(2, ['margherita', 'margherita']), had(3, ['funghi'])]).slice(0, 2)).toEqual(['funghi', 'margherita'])
  const off = had(1, ['mint-lemonade']); off.lines.forEach((l) => { l.voided = true })
  expect(slugs([off])).toEqual([])
})
test('who has only eaten halal is offered nothing else', () => {
  const halal = (o: Order[]) => dishesForYou(menu, o).slice(1).every((p) => halalFor(p).status === 'HALAL'), pork = menu.filter((p) => halalFor(p).status !== 'HALAL')
  const slug = must(menu.find((p) => halalFor(p).status === 'HALAL' && pork.some((q) => q.category === p.category))).slug, first = had(1, [slug])
  expect(halal([first])).toBe(true)
  first.lines.forEach((l) => { l.halal = false })
  expect(halal([first])).toBe(false)
})
test('a dish that left the menu is not offered', () => { const less: World = { ...w, hidden: [productId(w, 'margherita')] }; expect(dishesForYou(visibleProducts(less), [had(1, ['margherita'])]).some((p) => p.slug === 'margherita')).toBe(false) })
