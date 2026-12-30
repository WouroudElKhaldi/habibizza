import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { cataloguePizzas, contentsOf, fromCatalogue, halalFor, ingredient, ingredients, optionCatalog, type Choice, type Product } from '@hbz/fixtures'
import { halalLabel, halalOf, halalShort } from '@hbz/shared'
import { onlyWanted } from '../../apps/table/src/filter'
import { blank, line, must, productId } from './help'

const w = blank()
const by = (slug: string) => must(w.products.find((p) => p.slug === slug), slug)
const why = (p: Product) => { const h = halalFor(p); return h.status === 'HALAL' ? 'halal' : h.because.join('+') }

describe('halal marks', () => {
  it('the menu says exactly what is not halal, and why', () => {
    expect(Object.fromEntries(w.products.filter((p) => why(p) !== 'halal').map((p) => [p.slug, why(p)]))).toEqual({ diavola: 'pork', 'prosciutto-rucola': 'pork', 'vodka-pie': 'alcohol' })
  })
  it('every ingredient whose own name says pork or alcohol carries the tag', () => {
    const pork = /\bpork\b|bacon|prosciutto|pancetta|guanciale|mortadella|nduja|\bspeck\b|\bcooked-ham\b|spicy-salami/, alcohol = /vodka|\bwine\b|\bbeer\b|whisk|\brum\b|liqueur/
    const untagged = [...ingredients.values()].filter((i) => (pork.test(i.key) && !i.tags.includes('contains-pork')) || (alcohol.test(i.key) && !i.tags.includes('contains-alcohol')))
    expect(untagged.filter((i) => !/beef|turkey|halal|vegan|free/.test(i.key)).map((i) => i.key)).toEqual([])
  })
  it('every ingredient with pork says so in both languages, and nothing else does', () => {
    const says = (i: { name: string; nameAr: string }) => [/\bpork\b/i.test(i.name), /خنزير/.test(i.nameAr)]
    for (const i of ingredients.values()) expect([i.key, ...says(i)]).toEqual([i.key, i.tags.includes('contains-pork'), i.tags.includes('contains-pork')])
  })
  it('one pork topping on one half is enough, and taking it off again brings the halal mark back', () => {
    const p = by('margherita'), pork: Choice = { key: 'pork-pepperoni', portion: 'LEFT', intensity: 'LIGHT' }
    expect(halalFor(p, { ...line(w, 'margherita').pick, choices: [pork] })).toEqual({ status: 'NOT_HALAL', because: ['pork'] })
    expect(halalFor(p, line(w, 'margherita').pick)).toEqual({ status: 'HALAL' })
  })
  it('half and half: the other half counts too', () => expect(halalFor(by('margherita'), line(w, 'margherita', { other: productId(w, 'diavola') }).pick, by('diavola')).status).toBe('NOT_HALAL'))
  it('what a scholar has to look at gets no halal mark, and no invented reason', () => {
    const h = halalOf([ingredient('marshmallow').tags])
    expect(h).toEqual({ status: 'NOT_HALAL', because: [] })
    expect([halalLabel(h)[0], halalShort(h)[0]]).toEqual(['Not confirmed as halal', 'Halal not confirmed'])
    // A label that starts with the word halal is read as halal.
    expect([halalLabel(h)[1], halalShort(h)[1]]).toEqual(['لم يُؤكَّد أنه حلال', 'لم يُؤكَّد أنه حلال'])
  })
  it('pork and alcohol together are both named', () => {
    const h = halalFor(by('vodka-pie'), line(w, 'vodka-pie', { choices: [{ key: 'pork-bacon', portion: 'WHOLE', intensity: 'NORMAL' }] }).pick)
    expect(halalLabel(h)).toEqual(['Not halal · pork and alcohol', 'غير حلال · لحم خنزير وكحول'])
    expect(halalShort(h)).toEqual(['Not halal · pork, alcohol', 'غير حلال · خنزير وكحول'])
  })
  it('any choice of ingredients: marked not halal exactly when something tagged is on the pizza', () => {
    const keys = [...optionCatalog.cheese, ...optionCatalog.topping, ...optionCatalog.extra].map(([k]) => k), pizzas = w.products.filter((p) => p.kind === 'PIZZA')
    fc.assert(fc.property(fc.constantFrom(...pizzas), fc.option(fc.constantFrom(...pizzas), { nil: undefined }), fc.uniqueArray(fc.constantFrom(...keys), { maxLength: 6 }), fc.option(fc.constantFrom(...optionCatalog.sauce.map(([k]) => k)), { nil: undefined }), (p, other, add, sauce) => {
      const pick = { ...line(w, p.slug).pick, choices: add.map((key): Choice => ({ key, portion: 'WHOLE', intensity: 'NORMAL' })), ...(sauce ? { sauce } : {}), ...(other ? { other: other.id } : {}) }
      const tags = contentsOf(p, pick, other).flatMap((k) => ingredient(k).tags), h = halalFor(p, pick, other)
      expect(add.every((k) => contentsOf(p, pick, other).includes(k))).toBe(true)
      expect(h).toEqual(halalOf([tags]))
      expect(h.status === 'NOT_HALAL').toBe(['contains-pork', 'contains-alcohol', 'religious-review'].some((x) => tags.includes(x)))
    }), { numRuns: 500 })
  })
  it('every pizza that can be imported from the catalogue keeps its mark', () => {
    for (const raw of cataloguePizzas) {
      const p = fromCatalogue(raw.name), tags = [raw.sauce, ...raw.toppings].flatMap((k) => ingredients.get(k)?.tags ?? [])
      if (tags.includes('contains-pork')) expect(why(p), raw.name).toContain('pork')
      if (tags.includes('contains-alcohol')) expect(why(p), raw.name).toContain('alcohol')
    }
  })
  it('"halal only" leaves no dish with pork or alcohol, and hides nothing that is halal', () => {
    const shown = onlyWanted(w.products, { halal: true })
    expect(shown.map(why).every((x) => x === 'halal')).toBe(true)
    expect(shown).toHaveLength(w.products.length - 3)
  })
  it('the table page finds a dish by what is in it, after those with that name, and by price', () => {
    const names = (f: Parameters<typeof onlyWanted>[1]) => onlyWanted(w.products, f).map((p) => p.name[0])
    expect(names({ query: 'mozzarella' }).length).toBeGreaterThan(3)
    expect(names({ query: 'margherita' })[0]).toBe('Margherita')
    const cheap = onlyWanted(w.products, { under: 1200 })
    expect(cheap.length).toBeGreaterThan(0)
    expect(cheap.every((p) => p.variants.some((v) => v.priceMinor <= 1200))).toBe(true)
    expect(cheap.length).toBeLessThan(w.products.length)
  })
})
