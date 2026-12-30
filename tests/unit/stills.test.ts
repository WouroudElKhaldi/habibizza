import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { sceneOf, seedWorld } from '@hbz/fixtures'
import { hash } from '@hbz/pizza'

const made = readFileSync('apps/mobile/src/pizza/stills.ts', 'utf8')
test('every pizza of the menu has its finished picture (if not: node scripts/pizza-stills.mjs)', () => {
  const pizzas = seedWorld(Date.now()).products.filter((p) => p.base.crust)
  expect(pizzas.length).toBeGreaterThan(10)
  for (const p of pizzas) {
    const key = hash(JSON.stringify(sceneOf(p)))
    // The lists draw a pizza from the usual choice, the pages from the dish itself: both must find the same picture.
    const picked = sceneOf(p, { productId: p.id, size: 'M', ...(p.base.crust ? { crust: p.base.crust } : {}), ...(p.base.sauce ? { sauce: p.base.sauce } : {}), choices: [], removed: [] })
    expect(hash(JSON.stringify(picked)), p.slug).toBe(key)
    expect(made, p.slug).toContain(`  ${key}: [`)
    for (const px of [192, 720]) expect(existsSync(`apps/mobile/assets/pizzas/${p.slug}-${px}.webp`), p.slug).toBe(true)
  }
})
