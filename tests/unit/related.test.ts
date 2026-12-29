import { expect, test } from 'vitest'
import { seedProducts as products, relatedTo, type Product } from '@hbz/fixtures'

const of = (slug: string): Product => { const p = products.find((x) => x.slug === slug); if (!p) throw new Error(slug); return p }

test('a pizza comes first, then its own category, and never the whole menu', () => {
  for (const p of products.filter((x) => x.base.crust)) {
    const list = relatedTo(products, p)
    expect(list[0]?.id).toBe(p.id)
    expect(list.length).toBeLessThanOrEqual(6)
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length)
    const flags = list.map((x) => x.category === p.category)
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)))
    expect(list.some((x) => x.category === 'sides')).toBe(false)
  }
})
test('the sweet pizza does not stand next to salty ones', () => { expect(relatedTo(products, of('nutella-strawberry')).every((x) => x.category === 'sweet')).toBe(true) })
