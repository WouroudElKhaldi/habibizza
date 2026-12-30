import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { seedIngredients } from '../../prisma/seed-catalogue.ts'
import { cataloguePizzas } from '../../src/modules/catalog/catalogue.ts'
import { restaurant } from '../base/people.ts'
import { need } from '../rules/screens.ts'

type Option = { id: string; name: string; isAvailable: boolean; priceDeltaMinor: number }
type Product = { card: { id: string; slug: string; name: string; isAvailable: boolean; fromPriceMinor: number; badge: string | null }; variants: { id: string; code: string; priceMinor: number; isDefault: boolean }[]; ingredients: { id: string; key: string; isRequired?: boolean; isRemovable: boolean; portion: string }[]; groups: { id: string; options: Option[] }[] }
type Staff = { product: Product; isActive: boolean }
type Menu = { products: Product[]; groups: { id: string; options: Option[] }[] }

let r: Awaited<ReturnType<typeof restaurant>>, boss: Record<string, string>, chef: Record<string, string>, ingredient: (key: string) => string
beforeAll(async () => {
  r = await restaurant('editor')
  await seedIngredients(r.prisma)
  const ids = new Map((await r.prisma.ingredient.findMany()).map((i) => [i.key, i.id]))
  ingredient = (key) => need(ids.get(key))
  boss = await r.cookie((await r.staff('owner')).id)
  chef = await r.cookie((await r.staff('chef', r.A)).id)
})
beforeEach(() => r.calm())
afterAll(() => r.app.close())

const menu = async (branch = r.A) => (await r.ask<Menu>('GET', `/menu?branchId=${branch}`)).json
const seen = async (id: string, branch = r.A) => (await menu(branch)).products.find((p) => p.card.id === id)
const soon = { timeout: 5_000, interval: 200 }
const M = (priceMinor: number) => ({ code: 'M', name: 'Medium', priceMinor, visualScale: 1, isDefault: true })
const make = async (name: string, more: object = {}, by = boss) => { const a = await r.ask<Staff>('POST', '/staff/products', { name, description: 'For the test', kind: 'PIZZA', isActive: true, ...more }, by); expect(a.status).toBe(201); return a.json }
const priced = async (name: string, more: object = {}) => { const { product: { card } } = await make(name, more); expect((await r.ask('PUT', `/staff/products/${card.id}/variants`, { items: [M(1200)] }, boss)).status).toBe(200); return card.id }

describe('what ran out', () => {
  it('goes with everything that needs it within 5 seconds, only in its own branch, and comes back', async () => {
    const needs = await priced('Needs mozzarella', { ingredients: [{ ingredientId: ingredient('mozzarella') }] }), without = await priced('Without'), optional = await priced('Only a little', { ingredients: [{ ingredientId: ingredient('mozzarella'), isRequired: false }] })
    const group = (await r.ask<{ id: string }>('POST', '/staff/option-groups', { name: 'More cheese', display: 'multiple', options: [{ name: 'Mozzarella', priceDeltaMinor: 100, ingredientId: ingredient('mozzarella') }, { name: 'Air', priceDeltaMinor: 0 }] }, boss)).json.id
    expect((await r.ask('PUT', `/staff/products/${without}/groups`, { items: [{ groupId: group, minSelect: 0, maxSelect: 2 }] }, boss)).status).toBe(200)
    await expect.poll(async () => (await menu()).groups.length, soon).toBe(1)
    const set = (isAvailable: boolean) => r.ask<{ isAvailable: boolean }>('PATCH', `/staff/ingredients/${ingredient('mozzarella')}/availability`, { isAvailable, branchId: r.A }, chef)
    const state = async (b: string) => { const m = await menu(b), on = (id: string) => m.products.find((p) => p.card.id === id)?.card.isAvailable; return [on(needs), on(without), on(optional), m.groups[0]?.options.map((o) => o.isAvailable)] }
    const off = await set(false), at = Date.now()
    expect([off.status, off.json.isAvailable]).toEqual([200, false])
    await expect.poll(() => state(r.A), soon).toEqual([false, true, true, [false, true]])
    expect(Date.now() - at).toBeLessThan(5_000)
    expect(await state(r.B)).toEqual([true, true, true, [true, true]])
    const list = await r.ask<{ items: { key: string; isAvailable: boolean }[] }>('GET', '/staff/ingredients', undefined, chef)
    expect(list.json.items.filter((i) => !i.isAvailable).map((i) => i.key)).toEqual(['mozzarella'])
    expect((await set(true)).json.isAvailable).toBe(true)
    await expect.poll(() => state(r.A), soon).toEqual([true, true, true, [true, true]])
    expect(await r.prisma.auditLog.findMany({ where: { entityId: ingredient('mozzarella') }, orderBy: { createdAt: 'asc' }, select: { action: true, branchId: true } })).toEqual([{ action: 'ingredient.finished', branchId: r.A }, { action: 'ingredient.back', branchId: r.A }])
    expect(await r.prisma.outboxEvent.count({ where: { type: 'menu.availability' } })).toBe(2)
  })
  it('a dish that was counted down to nothing is back when somebody says so', async () => {
    const id = await priced('Counted')
    await r.prisma.branchProductAvailability.create({ data: { branchId: r.A, productId: id, stockCount: 0 } })
    await expect.poll(async () => (await seen(id))?.card.isAvailable, soon).toBe(false)
    const back = await r.ask<Staff>('PATCH', `/staff/products/${id}/availability`, { isAvailable: true, branchId: r.A }, chef)
    expect([back.status, back.json.product.card.isAvailable]).toEqual([200, true])
  })
  it('only in the own branch, only with the right, and only until later', async () => {
    const id = await priced('Guarded'), set = async (by: Record<string, string>, body: object) => { const a = await r.ask('PATCH', `/staff/products/${id}/availability`, { isAvailable: false, branchId: r.A, ...body }, by); return [a.status, a.code] }
    expect(await set(chef, { branchId: r.B })).toEqual([404, 'NOT_FOUND'])
    expect(await set(await r.cookie((await r.staff('rider', r.A)).id), {})).toEqual([403, 'FORBIDDEN'])
    expect(await set(chef, { resumesAt: '2020-01-01T10:00:00Z' })).toEqual([422, 'VALIDATION_FAILED'])
    expect((await r.ask('PATCH', `/staff/products/${randomUUID()}/availability`, { isAvailable: false, branchId: r.A }, chef)).status).toBe(404)
    expect((await r.ask('GET', '/staff/ingredients', undefined, boss)).status, 'the owner works in two branches').toBe(422)
    expect((await r.ask('GET', `/staff/ingredients?branchId=${r.B}`, undefined, chef)).status).toBe(404)
  })
})

describe('dishes', () => {
  it('a new one is not on the menu before it has a price, and only menu.price gives it one', async () => {
    const editor = await r.staff('manager')
    await r.prisma.userPermissionOverride.create({ data: { userId: editor.id, permissionId: (await r.prisma.permission.findUniqueOrThrow({ where: { key: 'menu.price' } })).id, effect: 'DENY' } })
    const by = await r.cookie(editor.id), { product, isActive } = await make('  Beirut   Night ', { nameAr: 'ليل بيروت', badge: 'New' }, by), id = product.card.id
    expect([product.card.name, product.card.slug, product.card.fromPriceMinor, product.variants, isActive]).toEqual(['Beirut   Night', 'beirut-night', 0, [], true])
    expect((await r.ask('PUT', `/staff/products/${id}/variants`, { items: [M(900)] }, by)).code).toBe('FORBIDDEN')
    expect((await r.ask('POST', '/staff/catalogue/import', { pizzaNames: ['Margherita'], basePriceMinor: 5 }, { ...by, 'idempotency-key': randomUUID() })).code).toBe('FORBIDDEN')
    const dear = { name: 'Dear', display: 'multiple', options: [{ name: 'Gold', priceDeltaMinor: 9_000 }] }
    expect((await r.ask('POST', '/staff/option-groups', dear, by)).code).toBe('FORBIDDEN')
    await new Promise((done) => setTimeout(done, 1_600))
    await menu()
    expect(await seen(id)).toBeUndefined()
    expect((await r.ask('PUT', `/staff/products/${id}/variants`, { items: [M(900)] }, boss)).status).toBe(200)
    await expect.poll(async () => (await seen(id))?.card.fromPriceMinor, soon).toBe(900)
    // Emptied, not forgotten: what is not sent stays.
    const edited = await r.ask<Staff>('PATCH', `/staff/products/${id}`, { name: 'Beirut Night', description: 'x', kind: 'PIZZA', badge: '' }, by)
    expect([edited.json.product.card.badge, (edited.json.product.card as { nameAr?: string }).nameAr, edited.json.isActive, edited.json.product.variants[0]?.priceMinor]).toEqual([null, 'ليل بيروت', true, 900])
    expect((await r.ask('PATCH', `/staff/products/${id}`, { name: 'Beirut Night', description: 'x', kind: 'PIZZA', isActive: false }, by)).status).toBe(200)
    await expect.poll(() => seen(id), soon).toBeUndefined()
  })
  it('finds a free address name, also for an Arabic one, and refuses what cannot be shown', async () => {
    const slug = async (name: string) => (await make(name)).product.card.slug
    expect([await slug('Twin'), await slug('Twin'), await slug('Twin!')]).toEqual(['twin', 'twin-2', 'twin-3'])
    expect(await slug('بيتزا')).toMatch(/^[0-9a-f]{12}$/)
    const bad = async (body: object) => (await r.ask('POST', '/staff/products', { name: 'X', description: '', kind: 'PIZZA', ...body }, boss)).status
    expect([await bad({ name: '   ' }), await bad({ name: 'a\u0007b' }), await bad({ categoryIds: [randomUUID()] }), await bad({ ingredients: [{ ingredientId: randomUUID() }] }), await bad({ stationId: randomUUID() })]).toEqual([422, 422, 422, 422, 422])
  })
  it('keeps the rules of an ingredient that the screen did not send; without a half it lies on the whole pizza', async () => {
    const id = await priced('Two halves', { ingredients: [{ ingredientId: ingredient('mozzarella'), isRemovable: false }] })
    const a = await r.ask<Staff>('PATCH', `/staff/products/${id}`, { name: 'Two halves', description: 'x', kind: 'PIZZA', ingredients: [{ ingredientId: ingredient('mozzarella'), portion: 'LEFT' }, { ingredientId: ingredient('fresh-basil') }] }, boss)
    expect(a.json.product.ingredients.map((i) => [i.key, i.isRemovable, i.portion])).toEqual([['mozzarella', false, 'LEFT'], ['fresh-basil', true, 'WHOLE']])
  })
  it('meat on a Margherita: no longer vegetarian, whatever tags the screen sends', async () => {
    const on = (...keys: string[]) => ({ ingredients: keys.map((k) => ({ ingredientId: ingredient(k) })), dietaryTags: ['vegetarian'] }), base = ['classic-hand-tossed', 'mozzarella', 'fresh-basil']
    const id = await priced('Garden Margherita', on(...base)), plain = async () => (await r.ask<{ items: { id: string }[] }>('GET', '/products?limit=100&dietary=vegetarian')).json.items.map((c) => c.id)
    await expect.poll(plain, soon).toContain(id)
    const save = async (...keys: string[]) => (await r.ask<{ product: { card: { dietaryTags: string[] } } }>('PATCH', `/staff/products/${id}`, { name: 'Garden Margherita', description: 'x', kind: 'PIZZA', ...on(...keys) }, boss)).json.product.card.dietaryTags
    expect(await save(...base, 'beef-pepperoni')).toEqual([])
    await expect.poll(plain, soon).not.toContain(id)
    expect(await save(...base)).toEqual(['vegetarian'])
    await expect.poll(plain, soon).toContain(id)
  })
  it('an old copy of a dish does not overwrite a newer one, and what is typed in Arabic is saved', async () => {
    type Full = { updatedAt: string; product: { card: { badgeAr: string | null }; popularOptionIds: string[]; variants: { nameAr: string | null }[] } }
    const id = await priced('Two people'), one = await r.prisma.product.findUniqueOrThrow({ where: { id } })
    const group = (await r.ask<{ id: string; options: { id: string }[] }>('POST', '/staff/option-groups', { name: 'On top', display: 'multiple', options: [{ name: 'Olives', priceDeltaMinor: 150 }] }, boss)).json, option = need(group.options[0])
    const save = (more: object) => r.ask<Full>('PATCH', `/staff/products/${id}`, { name: 'Two people', description: 'x', kind: 'PIZZA', ...more }, boss)
    expect((await r.ask('PUT', `/staff/products/${id}/groups`, { items: [{ groupId: group.id, minSelect: 0, maxSelect: 1 }] }, boss)).status).toBe(200)
    const late = await save({ updatedAt: one.updatedAt.toISOString(), badge: 'Lost' }), seen = String(late.details?.['updatedAt'])
    expect([late.status, late.code]).toEqual([409, 'VERSION_CONFLICT'])
    const a = await save({ updatedAt: seen, badge: 'New', badgeAr: 'جديد', popularOptionIds: [option.id] })
    expect([a.status, a.json.product.card.badgeAr, a.json.product.popularOptionIds]).toEqual([200, 'جديد', [option.id]])
    expect((await save({ popularOptionIds: [randomUUID()] })).status).toBe(422)
    const sized = await r.ask<Full>('PUT', `/staff/products/${id}/variants`, { items: [{ ...M(900), nameAr: 'وسط' }] }, boss)
    expect(sized.json.product.variants.map((v) => v.nameAr)).toEqual(['وسط'])
  })
  it('sizes: they can change places, go and come back as the same size', async () => {
    const id = (await make('Sized')).product.card.id, S = { ...M(800), code: 'S', name: 'Small', isDefault: false }
    const put = async (items: object[]) => { const a = await r.ask<Staff>('PUT', `/staff/products/${id}/variants`, { items }, boss); return a.status === 200 ? a.json.product.variants.map((v) => [v.code, v.priceMinor, v.id] as const) : a.status }
    const first = await put([S, M(1000)])
    if (typeof first === 'number') throw new Error(`answered ${first}`)
    const [s, m] = first.map((v) => v[2])
    expect(await put([{ ...S, id: s, code: 'M' }, { ...M(1000), id: m, code: 'S' }])).toEqual([['M', 800, s], ['S', 1000, m]])
    expect(await put([M(1100)])).toEqual([['M', 1100, s]])
    expect(await put([M(1100), S])).toEqual([['M', 1100, s], ['S', 800, m]])
    // The small one becomes the medium one while the old medium one goes.
    expect(await put([{ ...M(700), id: m }])).toEqual([['M', 700, m]])
    expect([await put([S]), await put([M(1), M(2)]), await put([M(1), { ...S, isDefault: true }]), await put([{ ...M(1), id: randomUUID() }])]).toEqual([422, 422, 422, 422])
  })
  it('an archived one is gone for everybody, once', async () => {
    const id = await priced('Old')
    expect([(await r.ask('DELETE', `/staff/products/${id}`, undefined, boss)).status, (await r.ask('DELETE', `/staff/products/${id}`, undefined, boss)).status, (await r.ask('PATCH', `/staff/products/${id}`, { name: 'Old', description: '', kind: 'PIZZA' }, boss)).status]).toEqual([204, 404, 404])
    await expect.poll(() => seen(id), soon).toBeUndefined()
  })
  it('an archived one comes back switched off, with its own price and address name', async () => {
    type Page = { items: { product: { card: { id: string; slug: string }; variants: { priceMinor: number }[] }; isActive: boolean }[] }
    const id = await priced('Comeback'), list = async (archived: boolean) => (await r.ask<Page>('GET', `/staff/products?branchId=${r.A}&limit=100&archived=${archived}`, undefined, boss)).json.items.find((d) => d.product.card.id === id)
    const before = await list(false), back = (cookie = boss) => r.ask<Page['items'][number]>('POST', `/staff/products/${id}/restore`, undefined, cookie)
    expect([before?.isActive, await list(true), (await back()).status]).toEqual([true, undefined, 404])
    await r.ask('DELETE', `/staff/products/${id}`, undefined, boss)
    // Another dish with the same name in between gets another address name.
    const other = await priced('Comeback')
    expect([await list(false), !!(await list(true)), (await back(await r.cookie((await r.staff('manager', r.A)).id))).status]).toEqual([undefined, true, 403])
    const { status, json: data } = await back()
    expect([status, data.isActive, data.product.card.slug, data.product.variants.map((v) => v.priceMinor)]).toEqual([200, false, before?.product.card.slug, before?.product.variants.map((v) => v.priceMinor)])
    expect([!!(await list(false)), await list(true), (await back()).status]).toEqual([true, undefined, 404])
    expect(new Set(await r.prisma.product.findMany({ where: { id: { in: [id, other] } }, select: { slug: true } })).size).toBe(2)
    expect(await seen(id)).toBeUndefined()
  })
  it('the menu belongs to all branches, so somebody of one branch cannot change it', async () => {
    expect((await r.ask('POST', '/staff/products', { name: 'Mine', description: '', kind: 'PIZZA' }, await r.cookie((await r.staff('manager', r.A)).id))).code).toBe('FORBIDDEN')
  })
})

describe('option groups', () => {
  it('stay in limits that a dish can keep', async () => {
    const dish = await priced('Limits'), add = (options: object[], display = 'multiple') => r.ask<{ id: string; options: Option[] }>('POST', '/staff/option-groups', { name: 'Sauces', display, options }, boss), o = (name: string, more = {}) => ({ name, priceDeltaMinor: 50, ...more })
    const g = (await add([o('One'), o('Two')])).json, link = async (minSelect: number, maxSelect: number, groupId = g.id) => (await r.ask('PUT', `/staff/products/${dish}/groups`, { items: [{ groupId, minSelect, maxSelect }] }, boss)).status
    expect([await link(2, 1), await link(3, 3), await link(0, 1, randomUUID()), await link(2, 2)]).toEqual([422, 422, 422, 200])
    const edit = (options: object[], display = 'multiple') => r.ask<{ options: Option[] }>('PATCH', `/staff/option-groups/${g.id}`, { name: 'Sauces', display, options }, boss)
    expect([(await edit([o('One')])).status, (await edit([o('One'), o('Two')], 'single')).status, (await edit([o('One', { id: randomUUID() }), o('Two')])).status]).toEqual([422, 422, 422])
    const kept = need(g.options[1]).id, now = await edit([o('Second', { id: kept, priceDeltaMinor: 70 }), o('Three')])
    expect([now.status, now.json.options.map((x) => [x.name, x.priceDeltaMinor]), now.json.options[0]?.id]).toEqual([200, [['Second', 70], ['Three', 50]], kept])
    const halves = async (allowsHalves?: boolean) => (await r.ask<{ allowsHalves: boolean }>('PATCH', `/staff/option-groups/${g.id}`, { name: 'Sauces', display: 'multiple', options: now.json.options.map(({ id, name, priceDeltaMinor }) => ({ id, name, priceDeltaMinor })), ...(allowsHalves === undefined ? {} : { allowsHalves }) }, boss)).json.allowsHalves
    expect([await halves(true), await halves(), await halves(false)]).toEqual([true, true, false])
    expect((await add([o('A', { isDefault: true }), o('B', { isDefault: true })], 'single')).status).toBe(422)
  })
})

it('categories: added at the end, hidden and shown', async () => {
  const add = (await r.ask<{ id: string; slug: string }>('POST', '/staff/categories', { name: 'Lunch', nameAr: 'غداء' }, boss)).json, guests = async () => (await r.ask<{ items: { slug: string }[] }>('GET', '/categories')).json.items.map((c) => c.slug)
  await expect.poll(guests, soon).toContain('lunch')
  expect((await r.ask('PATCH', `/staff/categories/${add.id}`, { name: 'Lunch', isActive: false }, boss)).status).toBe(200)
  await expect.poll(guests, soon).not.toContain('lunch')
  const all = await r.ask<{ items: { slug: string; isActive: boolean }[] }>('GET', '/staff/categories', undefined, boss)
  expect(all.json.items.find((c) => c.slug === 'lunch')).toMatchObject({ isActive: false })
  expect((await r.ask('PATCH', `/staff/categories/${randomUUID()}`, { name: 'X' }, boss)).status).toBe(404)
})

it('import: all pizzas of the catalogue, twice without doubles, and hidden', async () => {
  const before = await r.prisma.product.count(), bring = (pizzaNames: string[], more = {}) => r.ask<{ created: number; skipped: string[] }>('POST', '/staff/catalogue/import', { pizzaNames, ...more }, { ...boss, 'idempotency-key': randomUUID() }), all = cataloguePizzas.map((p) => p.name)
  const first = await bring(all, { basePriceMinor: 1500 }), again = await bring(all)
  expect([first.json, again.json.created, again.json.skipped.length]).toEqual([{ created: all.length, skipped: [] }, 0, all.length])
  expect(await r.prisma.product.count()).toBe(before + all.length)
  await new Promise((done) => setTimeout(done, 1_600))
  await menu()
  expect((await menu()).products.filter((p) => all.includes(p.card.name))).toEqual([])
  expect((await bring(['No such pizza'])).status).toBe(422)

  const ids: string[] = []
  let cursor: string | null = ''
  while (cursor !== null) {
    const page: { json: { items: Staff[]; nextCursor: string | null } } = await r.ask('GET', `/staff/products?branchId=${r.A}&limit=50${cursor && `&cursor=${cursor}`}`, undefined, boss)
    ids.push(...page.json.items.map((x) => x.product.card.id))
    cursor = page.json.nextCursor
  }
  expect([ids.length, new Set(ids).size]).toEqual(Array(2).fill(await r.prisma.product.count({ where: { deletedAt: null } })))
})
