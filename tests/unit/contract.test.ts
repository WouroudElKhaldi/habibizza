import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { billOf, tableState, whereIs, type Order, type OrderLine, type Payment, type Product, type World } from '@hbz/fixtures'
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

const product = (p: Product): Schemas['Product'] => ({
  card: { id: p.id, slug: p.slug, name: p.name[0], nameAr: p.name[1], badge: p.badge?.[0] ?? null, fromPriceMinor: Math.min(...p.variants.map((v) => v.priceMinor)), thumbnailUrl: `https://media.example/${p.slug}.webp`, isAvailable: true, dietaryTags: p.tags, spiceLevel: p.spice, ratingAverage: p.rating, ratingCount: p.ratings },
  description: p.description[0], descriptionAr: p.description[1], kind: p.kind, ingredientTags: [], allergens: p.allergens, caloriesKcal: p.kcal, allowsHalves: p.kind === 'PIZZA',
  variants: p.variants.map((v) => ({ id: v.id, code: v.code, name: v.name[0], sizeLabel: v.sizeLabel, priceMinor: v.priceMinor, visualScale: v.visualScale, isDefault: v.isDefault })),
  groups: p.groups.map((g) => ({ id: g.id, name: g.name[0], nameAr: g.name[1], display: g.display, minSelect: g.min, maxSelect: g.max, options: g.options.map((o) => ({ id: o.id, name: o.name[0], nameAr: o.name[1], priceDeltaMinor: o.priceMinor, maxQuantity: 1, iconUrl: null, isDefault: o.isDefault, isAvailable: true })) })), art: [],
})
const orderLine = (l: OrderLine): Schemas['OrderLine'] => ({ id: l.id, productName: l.name[0], variantName: l.variantName[0], choices: l.labels.map((x) => x[0]), quantity: l.qty, unitPriceMinor: l.unitMinor, lineTotalMinor: l.totalMinor, guestName: l.guestName ?? null, kitchenStage: l.stage })
const bill = (x: World, id: string) => { const b = billOf(x, id); return { currency: b.totals.currency, items: b.items.map((i) => ({ orderItemId: i.lineId, name: i.name[0], guestName: i.guestName ?? null, lineTotalMinor: i.dueMinor, coveredMinor: i.coveredMinor })), totals: b.totals } }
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
  it('guests, shares and bills', () => Object.values(w.sessions).forEach((s) => {
    s.guests.forEach((g) => conforms('TableGuest', { id: g.id, displayName: g.name, colorIndex: g.color, isMe: false }))
    s.shares.forEach((x) => conforms('BillShare', { id: x.id, label: x.label, mode: x.mode, status: x.status, amountMinor: x.amountMinor, tipMinor: x.tipMinor, items: x.items.map((i) => ({ orderItemId: i.lineId, allocatedMinor: i.minor })) }))
    const known = Object.keys(must(doc.components.schemas['Bill']?.properties)), mine = bill(w, s.id)
    expect(Object.keys(mine).filter((k) => !known.includes(k))).toEqual([])
    conforms('Quote', mine.totals)
  }))
  it('payments. Known gap: the contract does not have WHISH_QR yet, the owner’s own QR code', () => {
    const methods = enumOf('Payment', 'method')
    expect(methods, 'the gap is closed: remove this exception').not.toContain('WHISH_QR')
    w.payments.filter((p: Payment) => p.method !== 'WHISH_QR').forEach((p) => conforms('Payment', { id: p.id, status: p.status === 'UNPAID' ? 'PENDING' : p.status, method: p.method, amountMinor: p.amountMinor, currency: w.settings.currency }))
  })
  it('every refusal the screens react to is a code of the contract', () => {
    const codes = must(doc.components.schemas['Error']?.properties?.['error']?.properties?.['code']?.enum)
    const used = [...readFileSync(new URL('../../packages/fixtures/src/types.ts', import.meta.url), 'utf8').split('export type ErrorCode =')[1]?.split('export type')[0]?.matchAll(/'([A-Z_]+)'/g) ?? []].map((m) => m[1] ?? '')
    expect(used.length).toBeGreaterThan(30)
    expect(used.filter((c) => !codes.includes(c))).toEqual([])
  })
})
