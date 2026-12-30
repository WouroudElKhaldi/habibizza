import { afterAll, beforeAll, expect, it } from 'vitest'
import type { Schemas } from '../../../../packages/contracts/src/index.ts'
import { branchName, isOpen, viewOf } from '../../../../packages/fixtures/src/index.ts'
import { worldFromServer, type ServerFacts } from '../../../../packages/fixtures/src/from-server.ts'
import { halalFor, removable, seedProducts, type Product } from '../../../../packages/fixtures/src/menu.ts'
import { priceOf } from '../../../../packages/fixtures/src/pricing.ts'
import { lineAvailable, withBranches } from '../../../../packages/fixtures/src/world.ts'
import { emptyWorld } from '../../../../packages/fixtures/src/seed.ts'
import { connect, type Db } from '../../prisma/db.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'

/** The website must look the same with the server as with the pretend restaurant: the demo database was made from it. */
let s: Awaited<ReturnType<typeof start>>, db: Db, facts: ServerFacts
const read = async <T>(path: string) => { const r = await s.call('GET', path); expect(r.status, path).toBe(200); return r.json as unknown as T }
async function ask(name = 'Beirut') {
  const branches = (await read<{ items: Schemas['Branch'][] }>('/branches')).items, id = branches.find((b) => b.name === name)?.id ?? ''
  return { facts: { branches, restaurant: await read<Schemas['Restaurant']>('/restaurant'), theme: await read<Schemas['Theme']>('/theme'), home: await read<Schemas['Home']>('/home'), menu: await read<Schemas['Menu']>(`/menu?branchId=${id}`) }, id }
}
beforeAll(async () => { const url = await freshDatabase('website'); db = connect(url); await seedDemo(db); s = await start(url); facts = (await ask()).facts })
afterAll(async () => { await s.app.close(); await db.$disconnect() })

/** Without what only one of the two knows: ids, the region, and which option is ticked (the server leaves that to the ingredients). */
const plain = ({ id: _, region: __, offIds: _off, ...p }: Product) => ({ ...p, tags: p.tags.toSorted(), allergens: p.allergens.toSorted(), base: { ...p.base, cheese: p.base.cheese.toSorted(), toppings: p.base.toppings.toSorted(), ...(p.base.split ? { split: { left: p.base.split.left.toSorted(), right: p.base.split.right.toSorted() } } : {}) },
  variants: p.variants.map(({ id: _v, ...v }) => v), groups: p.groups.map(({ id: _g, ...g }) => ({ ...g, options: g.options.map(({ id: _o, ...o }) => o) })) })

it('every dish arrives as the screens know it', () => {
  const w = worldFromServer(facts, facts.branches.find((b) => b.name === 'Beirut')?.id ?? '')
  expect(w.products.map((p) => p.slug)).toEqual(seedProducts.map((p) => p.slug))
  for (const [i, p] of seedProducts.entries()) {
    const got = w.products[i] as Product
    expect(plain(got), p.slug).toEqual(plain(p))
    // The same things can be left out, and the server has an id for each one.
    expect(removable(got).toSorted(), p.slug).toEqual(removable(p).toSorted())
    for (const k of removable(got)) expect(got.offIds?.[k], `${p.slug} ${k}`).toMatch(/^[0-9a-f-]{36}$/)
  }
})
it('prices and halal marks are the same as before', () => {
  const w = worldFromServer(facts, facts.branches[0]?.id ?? ''), old = emptyWorld()
  for (const [i, p] of w.products.entries()) {
    const was = old.products[i] as Product, pick = (x: Product) => ({ productId: x.id, size: x.variants[0]?.code ?? 'ONE', choices: [], removed: [] })
    expect(priceOf(w, pick(p)), p.slug).toBe(priceOf(old, pick(was)))
    expect(halalFor(p), p.slug).toEqual(halalFor(was))
  }
})
it('each branch keeps its own name, place and delivery', () => {
  const demo = withBranches(emptyWorld(), 0)
  for (const b of demo.branches) {
    const id = facts.branches.find((x) => x.name === b.name[0])?.id ?? '', w = worldFromServer(facts, id), o = viewOf(demo, b.id).settings
    expect(branchName(w)).toEqual(b.name)
    expect(w.settings).toMatchObject({ latitude: o.latitude, longitude: o.longitude, deliveryKm: o.deliveryKm, deliveryFeeMinor: o.deliveryFeeMinor, minOrderMinor: o.minOrderMinor, prepMin: o.prepMin, addressEn: o.addressEn, addressAr: o.addressAr, openHour: o.openHour, closeHour: o.closeHour, rate: 89_500, currency: 'USD' })
    expect(w.settings.contactPhone).toMatch(/^\+961 00 000 01\d$/)
    expect(isOpen(w)).toBe(facts.branches.find((x) => x.id === id)?.isOpenNow)
  }
  expect(worldFromServer(facts, facts.branches[0]?.id ?? '').look.live).toMatchObject({ corners: 'round', tokens: emptyWorld().look.live.tokens })
})
it('what is sold out in one branch is sold out there only', async () => {
  const beirut = facts.branches.find((b) => b.name === 'Beirut')?.id ?? '', sujuk = await db.ingredient.findFirstOrThrow({ where: { key: 'sujuk' } })
  await db.branchIngredientAvailability.create({ data: { branchId: beirut, ingredientId: sujuk.id, isAvailable: false } })
  const out = async (name: string) => { const { facts: f, id } = await ask(name), w = worldFromServer(f, id); return w.products.filter((p) => lineAvailable(w, { productId: p.id, size: 'M', choices: [], removed: [] }).length).map((p) => p.slug) }
  await expect.poll(() => out('Beirut'), { timeout: 20_000, interval: 500 }).toEqual(['sujuk-cheese'])
  expect(await out('Tripoli')).toEqual([])
})
it('the hours are those of today in Beirut, and holidays are the word of the server', () => {
  const [b] = facts.branches, sunday = Date.parse('2027-01-03T12:00:00+02:00'), closed = { ...facts, branches: [{ ...b as Schemas['Branch'], isOpenNow: false, hours: [{ dayOfWeek: 0, opensMin: 690, closesMin: 1500 }] }] }
  const on = (at: number) => worldFromServer(closed, b?.id ?? '', at)
  expect(on(sunday).hours).toEqual({ openNow: false, today: [[690, 1500]], everyDay: false })
  expect(on(sunday).settings).toMatchObject({ openHour: 11.5, closeHour: 25 })
  expect(on(sunday + 86_400_000).hours?.today).toEqual([])
  expect(isOpen(on(sunday))).toBe(false)
})
