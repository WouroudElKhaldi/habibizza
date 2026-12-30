import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { baseKeys, billOf, categories, guestFloors, halalFor, ingredient, removable, tableState, uid, whereIs, type Order, type OrderLine, type Payment, type Product, type World } from '@hbz/fixtures'
import type { Schemas } from '@hbz/contracts'
import { evening, must } from './help'

// The screens are designed on the fake data. If its shape drifts from openapi.yaml, connecting the real server later would break them.
type Doc = { components: { schemas: Record<string, { properties?: Record<string, { enum?: string[]; properties?: Record<string, { enum?: string[] }> }> }> } }
const doc = parse(readFileSync(new URL('../../docs/06-api-specification/openapi.yaml', import.meta.url), 'utf8')) as Doc
const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)
ajv.addSchema(doc, 'api')
function conforms(name: keyof Schemas, value: unknown) {
  const check = must(ajv.getSchema(`api#/components/schemas/${name}`), name)
  expect(check(value) ? [] : check.errors?.map((e) => `${name}${e.instancePath} ${e.message ?? ''} ${JSON.stringify(e.params)}`)).toEqual([])
}
const w = evening(), iso = (n: number) => new Date(n).toISOString()

const haram = (p: Product) => { const h = halalFor(p); return h.status === 'HALAL' ? [] : h.because }
const sideOf = (p: Product, k: string) => { const s = p.base.split; return !s || (s.left.includes(k) && s.right.includes(k)) ? 'WHOLE' : s.left.includes(k) ? 'LEFT' : 'RIGHT' }
const product = (p: Product): Schemas['Product'] => ({
  card: { id: p.id, slug: p.slug, name: p.name[0], nameAr: p.name[1], badge: p.badge?.[0] ?? null, fromPriceMinor: Math.min(...p.variants.map((v) => v.priceMinor)), thumbnailUrl: `https://media.example/${p.slug}.webp`, isAvailable: true, dietaryTags: p.tags, spiceLevel: p.spice, ratingAverage: p.rating, ratingCount: p.ratings,
    categoryIds: categories.filter((c) => c.slug === p.category).map((c) => uid('category:' + c.slug)), badgeAr: p.badge?.[1] ?? null, isHalal: halalFor(p).status === 'HALAL', containsHaram: haram(p) },
  description: p.description[0], descriptionAr: p.description[1], kind: p.kind, ingredientTags: [], allergens: p.allergens, caloriesKcal: p.kcal, allowsHalves: p.kind === 'PIZZA',
  variants: p.variants.map((v) => ({ id: v.id, code: v.code, name: v.name[0], nameAr: v.name[1], sizeLabel: v.sizeLabel, priceMinor: v.priceMinor, visualScale: v.visualScale, isDefault: v.isDefault })),
  groups: p.groups.map((g) => ({ id: g.id, key: g.key, allowsHalves: g.halves, name: g.name[0], nameAr: g.name[1], display: g.display, minSelect: g.min, maxSelect: g.max, options: g.options.map((o) => ({ id: o.id, ingredientKey: o.key, name: o.name[0], nameAr: o.name[1], priceDeltaMinor: o.priceMinor, maxQuantity: 1, iconUrl: null, isDefault: o.isDefault, isAvailable: true, dietaryTags: ingredient(o.key).tags, allergens: ingredient(o.key).allergens })) })), art: [], popularOptionIds: [],
  ingredients: baseKeys(p).map((k) => { const i = ingredient(k); return { id: uid('ingredient:' + k), key: k, kind: i.kind, portion: sideOf(p, k), isAvailable: true, name: i.name, nameAr: i.nameAr, isRemovable: removable(p).includes(k), dietaryTags: i.tags, allergens: i.allergens } }),
})
const orderLine = (l: OrderLine): Schemas['OrderLine'] => ({ id: l.id, productName: l.name[0], variantName: l.variantName[0], choices: l.labels.map((x) => x[0]), quantity: l.qty, unitPriceMinor: l.unitMinor, lineTotalMinor: l.totalMinor, guestId: guestId(l.guestId), guestName: l.guestName ?? null, kitchenStage: l.stage, productNameAr: l.name[1], variantNameAr: l.variantName[1], choicesAr: l.labels.map((x) => x[1]), allergens: l.allergens, containsHaram: l.haram, isHalal: l.halal, removed: l.removed.map((x) => x[0]), removedAr: l.removed.map((x) => x[1]) })
/** Guests of the demo have short ids. */
const guestId = (id?: string) => (id ? uid('guest:' + id) : null)
const bill = (x: World, id: string) => { const b = billOf(x, id); return { currency: b.totals.currency, items: b.items.map((i) => ({ orderItemId: i.lineId, name: i.name[0], nameAr: i.name[1], variantName: i.variantName[0], variantNameAr: i.variantName[1], guestId: guestId(i.guestId), guestName: i.guestName ?? null, lineTotalMinor: i.dueMinor, coveredMinor: i.coveredMinor, paidMinor: i.paidMinor })), totals: b.totals, reservedMinor: b.reservedMinor } }
const enumOf = (schema: string, field: string) => must(doc.components.schemas[schema]?.properties?.[field]?.enum, `${schema}.${field}`)

describe('fake data against openapi.yaml', () => {
  it.each(w.products.map((p) => [p.slug, p] as const))('product %s', (_, p) => conforms('Product', product(p)))
  it('every dish of every order', () => w.orders.flatMap((o) => o.lines).forEach((l) => conforms('OrderLine', orderLine(l))))
  it('every quote', () => w.orders.forEach((o) => conforms('Quote', o.quote)))
  it('order states, stages, ways to order and their history', () => {
    const states = enumOf('Order', 'status'), ways = enumOf('Order', 'fulfilment')
    w.orders.forEach((o: Order) => { expect(states).toContain(o.status); expect(ways).toContain(o.fulfilment); o.history.forEach((h) => { expect(states).toContain(h.status); expect(iso(h.at)).toMatch(/Z$/) }) })
  })
  it('tables with their state', () => w.tables.forEach((t) => conforms('DiningTable', { id: t.id, number: t.number, area: whereIs(w, t.id)?.[0] ?? '', seats: t.seats, qrUrl: `https://habibizza.example/t/${t.token}`, state: tableState(w, t), sessionId: t.sessionId ?? null })))
  it('the floor plan, for staff and for guests', () => {
    conforms('FloorPlan', w.plan)
    conforms('GuestPlan', { floors: guestFloors(w.plan), tables: w.tables.map((t) => ({ id: t.id, number: t.number, seats: t.seats, isTaken: tableState(w, t) !== 'FREE' })) })
  })
  it('sections of the home screen', () => w.look.live.sections.forEach((s) => expect(enumOf('HomeSection', 'type')).toContain(s.type)))
  it('guests, shares and bills', () => Object.values(w.sessions).forEach((s) => {
    s.guests.forEach((g) => conforms('TableGuest', { id: g.id, displayName: g.name, colorIndex: g.color, isMe: false, byStaff: g.byStaff ?? false }))
    s.shares.forEach((x) => conforms('BillShare', { id: x.id, label: x.label, mode: x.mode, status: x.status, amountMinor: x.amountMinor, tipMinor: x.tipMinor, refundedMinor: 0, guestId: guestId(x.guestId), method: x.method, expiresAt: x.status === 'PAID' ? null : iso(x.at + 600_000), items: x.items.map((i) => ({ orderItemId: i.lineId, allocatedMinor: i.minor })) }))
    const known = Object.keys(must(doc.components.schemas['Bill']?.properties)), mine = bill(w, s.id)
    expect(Object.keys(mine).filter((k) => !known.includes(k))).toEqual([])
    conforms('Quote', mine.totals)
  }))
  it('payments, also with the owner’s own QR code', () => {
    w.payments.forEach((p: Payment) => conforms('Payment', { id: p.id, status: p.status === 'UNPAID' ? 'PENDING' : p.status, method: p.method, amountMinor: p.amountMinor, tipMinor: p.tipMinor, refundedMinor: p.refundedMinor, currency: w.settings.currency }))
  })
  it('every refusal the screens react to is a code of the contract', () => {
    const codes = must(doc.components.schemas['Error']?.properties?.['error']?.properties?.['code']?.enum)
    const used = [...readFileSync(new URL('../../packages/fixtures/src/types.ts', import.meta.url), 'utf8').split('export type ErrorCode =')[1]?.split('export type')[0]?.matchAll(/'([A-Z_]+)'/g) ?? []].map((m) => m[1] ?? '')
    expect(used.length).toBeGreaterThan(30)
    expect(used.filter((c) => !codes.includes(c))).toEqual([])
  })
})
