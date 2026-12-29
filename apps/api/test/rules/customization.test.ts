import { describe, expect, it } from 'vitest'
import { allergensFor, baseKeys, contentsOf, halalFor, ingredient, removable, type Choice as ScreenChoice, type Pick, type Product as ScreenProduct } from '../../../../packages/fixtures/src/menu.ts'
import { priceOf } from '../../../../packages/fixtures/src/pricing.ts'
import { DomainError } from '../../src/errors.ts'
import { Intensity, Portion } from '../../src/generated/prisma/enums.ts'
import { make, type Choice, type Group, type Product, type Wish } from '../../src/modules/customization/customization.rules.ts'
import { unitPrice } from '../../src/modules/pricing/pricing.rules.ts'
import { dice } from './random.ts'
import { need, pizzas, screens } from './screens.ts'

/** A product of the screens the way the database holds it. */
const part = (key: string) => { const i = ingredient(key); return { id: key, kind: i.kind, allergens: i.allergens, dietaryTags: i.tags } }
const stored = (p: ScreenProduct): Product => ({
  id: p.id, allowsHalves: p.kind === 'PIZZA', allergens: p.allergens, dietaryTags: p.tags,
  ingredients: p.base.crust ? [{ ingredient: part(p.base.crust), isRemovable: false }, ...baseKeys(p).map((k) => ({ ingredient: part(k), isRemovable: removable(p).includes(k) }))] : [],
  groups: p.groups.map((g): Group => ({ id: g.key, display: g.display, allowsHalves: g.halves, minSelect: g.min, maxSelect: g.max, options: g.options.map((o) => ({ id: `${g.key}:${o.key}`, priceDeltaMinor: BigInt(o.priceMinor), maxQuantity: g.display === 'single' ? 1 : 2, isAvailable: true, ingredient: part(o.key) })) })),
})
const bySlug = (slug: string) => need(screens().products.find((p) => p.slug === slug)), menu = (slug: string) => stored(bySlug(slug))
const take = (optionId: string, more: Partial<Choice> = {}): Choice => ({ optionId, quantity: 1, portion: 'WHOLE', intensity: 'NORMAL', ...more })
const wish = (choices: Choice[] = [], removedIngredientIds: string[] = []): Wish => ({ choices, removedIngredientIds })
const refused = (f: () => unknown) => { try { f() } catch (e) { if (e instanceof DomainError) return [e.code, Object.values(e.details ?? {})[0]]; throw e } return 'allowed' }

describe('halal follows every change', () => {
  const says = (p: Product, w = wish(), other?: Product) => { const { isHalal, containsHaram } = make(p, w, other); return isHalal ? 'halal' : containsHaram.join('+') || 'nobody knows' }
  const with_ = (p: Product, dietaryTags: string[]): Product => ({ ...p, ingredients: [...p.ingredients, { ingredient: { id: 'new', kind: 'sweet', allergens: [], dietaryTags }, isRemovable: true }] })
  it.each([
    ['as on the menu', says(menu('margherita')), 'halal'],
    ['with pork added', says(menu('margherita'), wish([take('topping:pork-bacon')])), 'pork'],
    ['with pork on one half only', says(menu('margherita'), wish([take('topping:pork-bacon', { portion: 'LEFT' })])), 'pork'],
    ['with a sauce made with vodka', says(menu('margherita'), wish([take('sauce:vodka-sauce')])), 'alcohol'],
    ['both', says(menu('vodka-pie'), wish([take('topping:pork-bacon')])), 'pork+alcohol'],
    ['with another sauce than vodka', says(menu('vodka-pie'), wish([take('sauce:tomato-sauce')])), 'halal'],
    ['pork taken off', says(menu('prosciutto-rucola'), wish([], ['prosciutto-crudo'])), 'halal'],
    ['half with pork', says(menu('margherita'), wish(), menu('prosciutto-rucola')), 'pork'],
    ['something that a scholar has to look at', says(with_(menu('margherita'), ['religious-review'])), 'nobody knows'],
    ['something without any mark', says(with_(menu('margherita'), [])), 'nobody knows'],
    ['and taken off again', says(with_(menu('margherita'), []), wish([], ['new'])), 'halal'],
    ['a cola', says(menu('cola')), 'halal'],
    ['a drink with alcohol', says({ ...menu('cola'), dietaryTags: ['contains-alcohol'] }), 'alcohol'],
  ])('%s', (_, is, should) => { expect(is).toBe(should) })
})

describe('allergens', () => {
  it('go when the only thing with them goes, and come with what is added', () => {
    expect(make(menu('musakhan'), wish()).allergens).toContain('nuts')
    expect(make(menu('musakhan'), wish([], ['almonds'])).allergens).not.toContain('nuts')
    expect(make(menu('margherita'), wish([take('extra:walnuts')])).allergens).toContain('nuts')
    expect(make(menu('muhammara-cheese'), wish([], ['walnuts'])).allergens).toContain('nuts') // the sauce has them too
  })
  it('gluten follows the crust', () => {
    expect(make(menu('margherita'), wish()).allergens).toContain('gluten')
    expect(make(menu('margherita'), wish([take('crust:gluten-free')])).allergens).not.toContain('gluten')
  })
  it('what the chef noted by hand stays', () => { expect(make({ ...menu('margherita'), allergens: ['celery'] }, wish([], ['fior-di-latte'])).allergens).toContain('celery') })
})

describe('refused', () => {
  const m = menu('margherita'), many = (n: number) => ['mozzarella', 'cheddar', 'feta', 'akkawi'].slice(0, n).map((k) => take(`cheese:${k}`))
  const empty: Product = { ...m, ingredients: m.ingredients.filter((x) => x.ingredient.kind !== 'crust') }
  it.each<[string, () => unknown, unknown]>([
    ['three cheeses are fine', () => make(m, wish(many(3))), 'allowed'],
    ['four are not', () => make(m, wish(many(4))), ['OPTION_RULE_VIOLATED', 'cheese']],
    ['the same on both halves is one choice', () => make(m, wish([...many(2), take('cheese:halloumi', { portion: 'LEFT' }), take('cheese:halloumi', { portion: 'RIGHT' })])), 'allowed'],
    ['the same thing twice', () => make(m, wish([...many(1), ...many(1)])), ['OPTION_RULE_VIOLATED', 'twice']],
    ['two crusts', () => make(m, wish([take('crust:whole-wheat'), take('crust:gluten-free')])), ['OPTION_RULE_VIOLATED', 'crust']],
    ['half a crust', () => make(m, wish([take('crust:whole-wheat', { portion: 'LEFT' })])), ['OPTION_RULE_VIOLATED', 'crust:whole-wheat']],
    ['three times a topping', () => make(m, wish([take('topping:sujuk', { quantity: 3 })])), ['OPTION_RULE_VIOLATED', 'topping:sujuk']],
    ['half a time', () => make(m, wish([take('topping:sujuk', { quantity: 0.5 })])), ['OPTION_RULE_VIOLATED', 'topping:sujuk']],
    ['something from another menu', () => make(m, wish([take('extra:banana')])), ['OPTION_RULE_VIOLATED', 'extra:banana']],
    ['no crust at all', () => make(empty, wish()), ['OPTION_RULE_VIOLATED', 'crust']],
    ['but it can be chosen', () => make(empty, wish([take('crust:whole-wheat')])), 'allowed'],
    ['sold out', () => make({ ...m, groups: m.groups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, isAvailable: false })) })) }, wish(many(1))), ['ITEM_UNAVAILABLE', 'cheese:mozzarella']],
    ['without the sauce', () => make(m, wish([], ['san-marzano-crushed'])), ['OPTION_RULE_VIOLATED', 'san-marzano-crushed']],
    ['without something that is not on it', () => make(m, wish([], ['pork-bacon'])), ['OPTION_RULE_VIOLATED', 'pork-bacon']],
    ['half this and half the same', () => make(m, wish(), m), ['OPTION_RULE_VIOLATED', m.id]],
    ['half a cola', () => make(m, wish(), menu('cola')), ['OPTION_RULE_VIOLATED', menu('cola').id]],
    ['one sauce for two halves', () => make(m, wish([take('sauce:barbecue')]), menu('diavola')), ['OPTION_RULE_VIOLATED', 'sauce']],
  ])('%s', (_, f, answer) => { expect(refused(f)).toEqual(answer) })
})

it('10,000 random pizzas: the same price, contents, halal mark and allergens as on the screens, in any order', () => {
  const d = dice(31), w = screens(), wrong: string[] = []
  for (let n = 0; n < 10_000; n++) {
    const p = d.one(pizzas), other = d.yes(0.3) ? d.one(pizzas.filter((x) => x !== p && x.kind === 'PIZZA')) : undefined, half = p.kind === 'PIZZA' ? other : undefined, size = d.one(['S', 'M', 'L'] as const)
    const single = (key: 'crust' | 'sauce') => { const g = p.groups.find((x) => x.key === key); return g && d.yes(0.3) ? d.one(g.options).key : undefined }
    // The database keeps both sauces of a pizza that is split by itself, the screens only the first: that one is left alone here.
    const crust = single('crust'), sauce = half || p.base.split ? undefined : single('sauce')
    const more = p.groups.filter((g) => g.display === 'multiple').flatMap((g) => d.mixed(g.options).slice(0, d.int(0, Math.min(g.max, 2))).map((o) => ({ group: g.key, key: o.key, portion: d.one(Object.values(Portion)), intensity: d.one(Object.values(Intensity)) })))
    const fixed = [p, ...(half ? [half] : [])].flatMap((x) => baseKeys(x).filter((k) => !removable(x).includes(k)))
    const removed = d.some([...new Set([p, ...(half ? [half] : [])].flatMap(removable))].filter((k) => !fixed.includes(k)), 0.2)
    const pick: Pick = { productId: p.id, size, choices: more.map(({ key, portion, intensity }): ScreenChoice => ({ key, portion, intensity })), removed, ...(crust ? { crust } : {}), ...(sauce ? { sauce } : {}), ...(half ? { other: half.id } : {}) }
    const choices = [...(crust ? [take(`crust:${crust}`)] : []), ...(sauce ? [take(`sauce:${sauce}`)] : []), ...more.map((c) => take(`${c.group}:${c.key}`, { portion: c.portion, intensity: c.intensity }))]
    const sizes = [p, ...(half ? [half] : [])].map((x) => BigInt(need(x.variants.find((v) => v.code === size)).priceMinor)) as [bigint, bigint?]
    const seen = (list: Choice[]) => { const m = make(stored(p), wish(list, d.mixed(removed)), half && stored(half)); return { price: Number(unitPrice(sizes, m.extras)), on: [...m.ingredientIds].sort(), halal: m.isHalal, haram: m.containsHaram, allergens: m.allergens } }
    const h = halalFor(p, pick, half), here = seen(choices), known = new Set([p, ...(half ? [half] : [])].flatMap((x) => x.allergens.filter((a) => ![x.base.crust, ...baseKeys(x)].some((k) => ingredient(k).allergens.includes(a)))))
    const screen = { price: priceOf(w, pick), on: contentsOf(p, pick, half).sort(), halal: h.status === 'HALAL', haram: h.status === 'HALAL' ? [] : h.because, allergens: [...new Set([...allergensFor(p, pick, half), ...known])].sort() }
    if (JSON.stringify(here) !== JSON.stringify(screen)) wrong.push(`${p.slug} ${JSON.stringify(pick)}\n here   ${JSON.stringify(here)}\n screen ${JSON.stringify(screen)}`)
    if (JSON.stringify(seen(d.mixed(choices))) !== JSON.stringify(here)) wrong.push(`${n}: the order of the choices`)
  }
  expect(wrong.slice(0, 3).join('\n')).toBe('')
})
