import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { allergensFor, contentsOf, halalFor, ingredient, removable, seedProducts, type Product as ScreenProduct } from '../../../../packages/fixtures/src/menu.ts'
import { matches } from '../../../../packages/shared/src/lang.ts'
import { connect, seedId } from '../../prisma/db.ts'
import { seedCatalogue } from '../../prisma/seed-catalogue.ts'
import { seedDemo } from '../../prisma/seed-demo.ts'
import { freshDatabase } from '../base/database.ts'
import { start } from '../base/start.ts'
import { dice } from '../rules/random.ts'
import { need } from '../rules/screens.ts'
import { askAgain } from './ask-again.ts'

type Card = { id: string; slug: string; name: string; isAvailable: boolean; isHalal: boolean; containsHaram: string[]; categoryIds: string[]; fromPriceMinor: number; badgeAr: string | null; spiceLevel: number }
type Option = { id: string; isAvailable: boolean; ingredientKey: string | null; priceDeltaMinor: number }
type Group = { id: string; key: string; allowsHalves: boolean; options: Option[] }
type Dish = { card: Card; allergens: string[]; variants: { id: string; code: string; priceMinor: number; nameAr: string }[]; groups: { id: string; minSelect: number; maxSelect: number }[]; ingredients: { id: string; key: string; portion: string; isRemovable: boolean; isAvailable: boolean }[]; popularOptionIds: string[] }
type Menu = { version: string; categories: { id: string; slug: string }[]; products: Dish[]; groups: Group[] }
type Page = { items: Card[]; nextCursor: string | null }

let s: Awaited<ReturnType<typeof start>>, beirut = '', tripoli = ''
const read = async <T>(path: string) => { const r = await s.call('GET', path); expect(r.status, `${path}: ${r.text.slice(0, 300)}`).toBe(200); return r.json as unknown as T }
const menu = (branch = beirut) => read<Menu>(`/menu?branchId=${branch}`)
const dish = (m: Menu, slug: string) => need(m.products.find((p) => p.card.slug === slug)), option = (m: Menu, key: string) => need(m.groups.flatMap((g) => g.options).find((o) => o.ingredientKey === key))
const search = async (q: string, more = '') => (await read<Page>(`/products?limit=100&q=${encodeURIComponent(q)}${more}`)).items.map((c) => c.slug)

beforeAll(async () => {
  const url = await freshDatabase('menu_menu'), db = connect(url)
  await seedDemo(db)
  ;[beirut, tripoli] = await Promise.all(['Beirut', 'Tripoli'].map(async (name) => (await db.branch.findFirstOrThrow({ where: { name } })).id)) as [string, string]
  await db.$disconnect()
  s = await start(url)
})
afterAll(() => s.app.close())

describe('the whole menu', () => {
  it('says the same as the screens about every dish', async () => {
    const m = await menu(), keyOf = new Map(m.groups.flatMap((g) => g.options.map((o) => [o.id, o.ingredientKey] as const)))
    const here = m.products.map((p) => ({
      slug: p.card.slug, badge: p.card.badgeAr, halal: p.card.isHalal ? 'HALAL' : p.card.containsHaram, allergens: p.allergens, sizes: p.variants.map((v) => [v.code, v.priceMinor, v.nameAr]), from: p.card.fromPriceMinor, category: p.card.categoryIds.map((c) => m.categories.find((x) => x.id === c)?.slug),
      on: p.ingredients.map((i) => i.key).toSorted(), removable: p.ingredients.filter((i) => i.isRemovable).map((i) => i.key).toSorted(), popular: p.popularOptionIds.map((o) => keyOf.get(o)), groups: p.groups.map((g) => [m.groups.find((x) => x.id === g.id)?.key.replace('extra-sweet', 'extra'), g.minSelect, g.maxSelect]),
    }))
    const screens = seedProducts.map((p: ScreenProduct) => { const h = halalFor(p); return {
      slug: p.slug, badge: p.badge?.[1] ?? null, halal: h.status === 'HALAL' ? 'HALAL' : h.because, allergens: allergensFor(p), sizes: p.variants.map((v) => [v.code, v.priceMinor, v.name[1]]), from: Math.min(...p.variants.map((v) => v.priceMinor)), category: [p.category],
      on: contentsOf(p).toSorted(), removable: removable(p).toSorted(), popular: p.popularExtras, groups: p.groups.map((g) => [g.key, g.min, g.max]),
    } })
    expect(here).toEqual(screens)
  })
  it('knows which half an ingredient is on, and what may go on one half', async () => {
    const m = await menu(), { split } = need(seedProducts.find((p) => p.slug === 'cocktail-manoushe')).base
    expect(dish(m, 'cocktail-manoushe').ingredients.filter((i) => i.portion === 'LEFT').map((i) => i.key).toSorted()).toEqual(split?.left.toSorted())
    expect(dish(m, 'margherita').ingredients.every((i) => i.portion === 'WHOLE')).toBe(true)
    expect(m.groups.filter((g) => g.allowsHalves).map((g) => g.key).toSorted()).toEqual(['cheese', 'extra', 'extra-sweet', 'topping'])
  })
  it('is sent once: the second time the answer is empty', async () => {
    const first = await s.call('GET', `/menu?branchId=${beirut}`)
    expect(first.headers.get('cache-control')).toBe('public, no-cache')
    expect(await askAgain(`${s.base}/menu?branchId=${beirut}`, first.headers.get('etag'))).toEqual([304, ''])
  })
  it('of no branch, or of a hidden one, does not exist', async () => {
    expect((await s.call('GET', '/menu?branchId=00000000-0000-7000-8000-000000000000')).status).toBe(404)
    expect((await s.call('GET', '/menu')).status).toBe(422)
    await s.db.apart.branch.update({ where: { id: tripoli }, data: { isActive: false } })
    await expect.poll(async () => (await s.call('GET', `/menu?branchId=${tripoli}`)).status, { timeout: 5_000 }).toBe(404)
    await s.db.apart.branch.update({ where: { id: tripoli }, data: { isActive: true } })
    expect((await s.call('GET', `/menu?branchId=${tripoli}`)).status).toBe(200)
  })
})

describe('what ran out', () => {
  it('many guests at once get the same menu', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, () => menu(tripoli)))
    expect(new Set(all.map((m) => m.version)).size).toBe(1)
  })
  it('is gone within 5 seconds, in this branch only: the options with it and the dishes that need it', async () => {
    const before = await menu(), cheese = option(before, 'mozzarella'), using = before.products.filter((p) => p.ingredients.some((i) => i.key === 'mozzarella')).map((p) => p.card.slug), started = Date.now()
    expect(cheese.isAvailable).toBe(true)
    await s.db.apart.branchIngredientAvailability.create({ data: { branchId: beirut, ingredientId: seedId('ingredient:mozzarella'), isAvailable: false } })
    await expect.poll(async () => option(await menu(), 'mozzarella').isAvailable, { timeout: 5_000, interval: 200 }).toBe(false)
    expect(Date.now() - started).toBeLessThan(5_000)
    const after = await menu()
    expect(after.version).not.toBe(before.version)
    expect(after.products.filter((p) => !p.card.isAvailable).map((p) => p.card.slug)).toEqual(using)
    expect(using.length).toBeGreaterThan(3)
    expect(option(await menu(tripoli), 'mozzarella').isAvailable).toBe(true)
  })
  it('comes back by itself at the time that was set', async () => {
    const where = { branchId_ingredientId: { branchId: beirut, ingredientId: seedId('ingredient:mozzarella') } }
    await s.db.apart.branchIngredientAvailability.update({ where, data: { resumesAt: new Date(Date.now() - 1_000) } })
    await expect.poll(async () => option(await menu(), 'mozzarella').isAvailable, { timeout: 5_000 }).toBe(true)
  })
  it('a dish that is counted and at nothing, and one that is taken off the menu', async () => {
    const m = await menu(), ayran = dish(m, 'ayran').card.id, cola = dish(m, 'cola').card.id
    await s.db.apart.branchProductAvailability.create({ data: { branchId: beirut, productId: ayran, stockCount: 0 } })
    await s.db.apart.product.update({ where: { id: cola }, data: { isActive: false } })
    await expect.poll(async () => { const now = await menu(); return [dish(now, 'ayran').card.isAvailable, now.products.some((p) => p.card.id === cola)] }, { timeout: 5_000 }).toEqual([false, false])
    expect((await s.call('GET', `/products/cola?branchId=${beirut}`)).status).toBe(404)
    await s.db.apart.product.update({ where: { id: cola }, data: { isActive: true } })
  })
})

describe('search', () => {
  it.each([
    ['فطر', 'funghi'], ['mushroom', 'funghi'], ['MARGHERITA', 'margherita'], ['margarita', 'margherita'], ['peperoni', 'pepperoni'], ['quatro formagi', 'quattro-formaggi'], ['بيبرونى', 'pepperoni'], ['شيش طاووق', 'shish-taouk-toum'], ['مُحَمَّرَة', 'muhammara-cheese'], ['محمره', 'muhammara-cheese'],
  ])('%s finds %s', async (q, slug) => { expect(await search(q)).toContain(slug) })
  it('finds nothing for what is not there, and everything without a word', async () => {
    expect(await search('sushi')).toEqual([])
    expect((await search('')).length).toBe(seedProducts.length)
  })
  it('finds the same as the phone for 300 pieces of words, hits by name first', async () => {
    const d = dice(71), words = seedProducts.flatMap((p) => [...p.name, ...p.description, ...contentsOf(p).flatMap((k) => [ingredient(k).name, ingredient(k).nameAr])]).flatMap((t) => t.split(/\s+/)).filter((w) => w.length > 2), wrong: unknown[] = []
    for (let n = 0; n < 300; n++) {
      const w = d.one(words), a = d.int(0, w.length - 3), q = w.slice(a, a + d.int(3, 8)), found = await search(q), byName = (slug: string) => matches(q, ...need(seedProducts.find((p) => p.slug === slug)).name)
      const should = seedProducts.filter((p) => matches(q, ...p.name, ...p.description, ...contentsOf(p).flatMap((k) => [ingredient(k).name, ingredient(k).nameAr]))).map((p) => p.slug)
      if (JSON.stringify(found) !== JSON.stringify([...should.filter(byName), ...should.filter((x) => !byName(x))])) wrong.push({ q, found, should })
    }
    expect(wrong.slice(0, 3)).toEqual([])
  })
  it('filters', async () => {
    const all = (await read<Page>('/products?limit=100')).items, names = (f: (c: Card) => boolean) => all.filter(f).map((c) => c.slug), { categories } = await menu(), veggie = need(categories.find((c) => c.slug === 'veggie')).id
    expect(await search('', '&dietary=halal')).toEqual(names((c) => c.isHalal))
    expect(await search('', '&dietary=halal')).not.toContain('diavola')
    const plain = await search('', '&dietary=vegetarian')
    expect(plain).toEqual(expect.arrayContaining(['funghi', 'margherita']))
    // The same as the phone says, dish by dish.
    expect(plain).toEqual(names((c) => need(seedProducts.find((p) => p.slug === c.slug)).tags.some((t) => t === 'vegetarian' || t === 'vegan')))
    expect(await search('', '&maxSpice=0')).toEqual(names((c) => c.spiceLevel === 0))
    expect(await search('', '&maxPriceMinor=400')).toEqual(names((c) => c.fromPriceMinor <= 400))
    expect(await search('', '&category=veggie')).toEqual(names((c) => c.categoryIds.includes(veggie)))
    expect(await search('', '&category=nothing')).toEqual([])
  })
  it('gives pages without doubles or gaps', async () => {
    const seen: string[] = []
    let cursor: string | null = null
    do { const p: Page = await read(`/products?limit=4${cursor ? `&cursor=${cursor}` : ''}`); expect(p.items.length).toBeLessThanOrEqual(4); seen.push(...p.items.map((c) => c.slug)); cursor = p.nextCursor } while (cursor)
    expect(seen).toEqual((await read<Page>('/products?limit=100')).items.map((c) => c.slug))
    for (const bad of ['x', 'W10', Buffer.from('[1,2]').toString('base64url')]) expect((await s.call('GET', `/products?cursor=${bad}`)).status).toBe(422)
  })
})

describe('one dish', () => {
  it('has its groups complete, with its own least and most', async () => {
    const p = await read<{ card: Card; groups: (Group & { minSelect: number; maxSelect: number })[] }>(`/products/margherita?branchId=${beirut}`)
    expect(p.groups.map((g) => [g.key, g.minSelect, g.maxSelect, g.options.length > 3])).toEqual([['crust', 1, 1, true], ['sauce', 1, 1, true], ['cheese', 0, 3, true], ['topping', 0, 6, true], ['extra', 0, 4, true]])
    expect((await s.call('GET', '/products/nothing')).status).toBe(404)
  })
  it('its price as chosen', async () => {
    const m = await menu(), v = need(dish(m, 'margherita').variants.find((x) => x.code === 'M')), ask = async (more: object = {}) => { const r = await s.call('POST', '/menu/price', { branchId: beirut, variantId: v.id, choices: [], ...more }); return r.status === 200 ? r.json as unknown as { unitPriceMinor: number; isHalal: boolean; containsHaram: string[]; isAvailable: boolean } : r.json.error?.code }
    const bacon = option(m, 'pork-bacon'), other = dish(m, 'quattro-formaggi')
    expect(await ask()).toMatchObject({ unitPriceMinor: 1300, isHalal: true, containsHaram: [], isAvailable: true })
    expect(await ask({ choices: [{ optionId: bacon.id }] })).toMatchObject({ unitPriceMinor: 1600, isHalal: false, containsHaram: ['pork'] })
    expect(await ask({ choices: [{ optionId: bacon.id, portion: 'LEFT' }] })).toMatchObject({ unitPriceMinor: 1450, isHalal: false })
    expect(await ask({ otherHalfProductId: other.card.id })).toMatchObject({ unitPriceMinor: 1650 })
    expect(await ask({ choices: [{ optionId: option(m, 'toum-garlic-sauce').id, portion: 'LEFT' }] })).toBe('OPTION_RULE_VIOLATED')
    expect(await ask({ variantId: beirut })).toBe('NOT_FOUND')
    await s.db.apart.branchIngredientAvailability.create({ data: { branchId: beirut, ingredientId: seedId('ingredient:pork-bacon'), isAvailable: false } })
    await expect.poll(() => ask({ choices: [{ optionId: bacon.id }] }), { timeout: 5_000 }).toMatchObject({ unitPriceMinor: 1600, isAvailable: false })
  })
})

it('the home page: what the staff switched on, with dishes that exist', async () => {
  const h = await read<{ sections: { type: string; titleAr: string; config: { productIds?: string[] } }[]; products: Card[] }>(`/home?branchId=${tripoli}`), of = (type: string) => need(h.sections.find((x) => x.type === type)).config.productIds?.map((i) => need(h.products.find((p) => p.id === i)).slug)
  expect(h.sections.map((x) => x.type)).toEqual(['reorder', 'hero', 'categories', 'best', 'banner', 'collection', 'builder'])
  expect([of('best')?.[0], of('hero'), of('reorder')]).toEqual(['shish-taouk-toum', ['muhammara-cheese'], undefined])
  expect(of('collection')).toContain('lahm-bi-ajin')
  // The offer is over, so nothing speaks of it.
  await s.db.apart.promotion.updateMany({ where: { isAutomatic: true }, data: { endsAt: new Date(Date.now() - 1_000) } })
  expect((await read<{ sections: { type: string }[] }>('/home')).sections.map((x) => x.type)).not.toContain('banner')
})

// Up to three times: with all tests at once the computer is busy with other things, and this is about the server.
it('200 dishes: under 300 ms for 95 of 100, while the menu is read again and again', { retry: 2 }, async () => {
  const q = s.db.apart
  await seedCatalogue(connectAgain())
  await q.$executeRaw`INSERT INTO product_variants (id, product_id, code, name, price_minor, is_default, updated_at) SELECT gen_random_uuid(), p.id, c, c, 1500, c = 'M', now() FROM products p, unnest(ARRAY['S','M','L']) c WHERE NOT is_active`
  await q.$executeRaw`INSERT INTO product_customization_groups (product_id, group_id, min_select, max_select) SELECT p.id, g.id, 0, 3 FROM products p, customization_groups g WHERE NOT p.is_active`
  await q.$executeRaw`UPDATE products SET is_active = true`
  await expect.poll(async () => (await menu()).products.length, { timeout: 10_000 }).toBeGreaterThan(200)
  const times: number[] = []
  for (let i = 0; i < 100; i++) { const t = performance.now(); await s.call('GET', `/menu?branchId=${beirut}`); times.push(performance.now() - t); await new Promise((r) => setTimeout(r, 50)) }
  times.sort((a, b) => a - b)
  const size = (await s.call('GET', `/menu?branchId=${beirut}`)).text.length, report = `p50 ${Math.round(times[49] ?? 0)} ms, p95 ${Math.round(times[94] ?? 0)} ms, most ${Math.round(times[99] ?? 0)} ms, ${Math.round(size / 1024)} KB`
  expect(times[94], report).toBeLessThan(300)
  process.stdout.write(`menu: ${report}\n`)
})
let again: ReturnType<typeof connect> | undefined
const connectAgain = () => (again ??= connect(s.db.url))
afterAll(() => again?.$disconnect())
