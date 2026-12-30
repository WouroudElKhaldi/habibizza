import type { Schemas } from '@hbz/contracts'
import type { Text } from '@hbz/shared'
import { categories, categoryIcons, ingredients, ownSauce, type Group, type GroupKey, type Product, type Variant } from './menu'
import { builtInLook, emptyWorld } from './seed'
import type { HomeSection, Line, World } from './types'

/** Everything a guest may read, as the server said it. The first branch is the one the World is made for. */
export type ServerFacts = { restaurant: Schemas['Restaurant']; branches: Schemas['Branch'][]; menu: Schemas['Menu']; theme: Schemas['Theme']; home: Schemas['Home'] }
const both = (en: string, ar?: string | null): Text => [en, ar || en]
const groupKeys: GroupKey[] = ['crust', 'sauce', 'cheese', 'topping', 'extra']
/** A dessert has a shorter list of finishing touches, "extra-sweet": on the screens it is the same step. */
const groupKey = (key: string) => groupKeys.find((k) => key === k || key.startsWith(`${k}-`))

/** `whole`: for the staff, who also see what ran out. Otherwise saving the dish would take it off for good. */
export function productFromServer(p: Omit<Schemas['MenuProduct'], 'groups'> & { groups: { id: string; minSelect: number; maxSelect: number }[] }, menu: { categories: Schemas['Category'][]; groups: Schemas['MenuGroup'][] }, whole = false): Product {
  const { card } = p
  // What ran out but may be missing is simply not on it today. If the dish needs it, the server already calls the dish not available.
  const parts = p.ingredients.filter((i) => whole || i.isAvailable || !card.isAvailable), kinds = (...of: string[]) => parts.filter((i) => of.includes(i.kind)).map((i) => i.key), 
    // A recipe from the big catalogue names no crust. It still is a pizza: without one it would be judged by its tags and not by what is on it.
    crust = kinds('crust')[0] ?? (parts.length ? 'classic-hand-tossed' : '')
  // Two halves have two sauces; the first half's counts as the main one.
  const sauce = parts.filter((i) => i.kind === 'sauce').sort((a, b) => Number(b.portion === 'LEFT') - Number(a.portion === 'LEFT'))[0]?.key ?? ''
  const isSplit = parts.some((i) => i.portion !== 'WHOLE'), half = (side: 'LEFT' | 'RIGHT') => parts.filter((i) => i.kind !== 'crust' && (i.portion === side || i.portion === 'WHOLE')).map((i) => i.key)
  const groups = p.groups.flatMap((mine): Group[] => {
    const g = menu.groups.find((x) => x.id === mine.id), key = g && groupKey(g.key)
    if (!g || !key || g.display === 'removal') return []
    return [{ id: g.id, key, name: both(g.name, g.nameAr), display: g.display, min: mine.minSelect, max: mine.maxSelect, halves: g.allowsHalves,
      // The drawing and the halal mark go by the ingredient, so an option without one cannot be shown here.
      options: g.options.flatMap((o) => (o.ingredientKey ? [{ id: o.id, key: o.ingredientKey, name: both(o.name, o.nameAr), priceMinor: o.priceDeltaMinor, isDefault: g.display === 'single' && [crust, sauce].includes(o.ingredientKey) }] : [])) }]
  })
  const options = new Map(menu.groups.flatMap((g) => g.options.map((o) => [o.id, o.ingredientKey] as const)))
  return {
    id: card.id, slug: card.slug, name: both(card.name, card.nameAr), description: both(p.description, p.descriptionAr), kind: p.kind === 'BUILDER' ? 'PIZZA' : p.kind, category: menu.categories.find((c) => card.categoryIds.includes(c.id))?.slug ?? '', region: '',
    base: isSplit ? { crust, sauce, cheese: [], toppings: [], split: { left: half('LEFT'), right: half('RIGHT') } } : { crust, sauce, cheese: kinds('cheese'), toppings: parts.filter((i) => !['crust', 'sauce', 'cheese'].includes(i.kind)).map((i) => i.key) },
    tags: card.dietaryTags, allergens: p.allergens, spice: card.spiceLevel, kcal: p.caloriesKcal ?? 0, rating: card.ratingAverage, ratings: card.ratingCount, badge: card.badge ? both(card.badge, card.badgeAr) : null,
    variants: p.variants.map((v): Variant => ({ id: v.id, code: v.code as Variant['code'], name: both(v.name, v.nameAr), sizeLabel: v.sizeLabel ?? null, priceMinor: v.priceMinor, visualScale: v.visualScale, isDefault: v.isDefault })),
    offIds: Object.fromEntries(p.ingredients.filter((i) => i.isRemovable).map((i) => [i.key, i.id])),
    groups, popularExtras: p.popularOptionIds.flatMap((id) => options.get(id) ?? []),
  }
}

/** A dish as it was put together on the screen, in the words of the server. Nothing when the menu no longer has it. */
export function wishOf(products: Product[], l: Line): Omit<Schemas['CartItemInput'], 'cartVersion'> | undefined {
  const p = products.find((x) => x.id === l.pick.productId), v = p?.variants.find((x) => x.code === l.pick.size) ?? p?.variants[0], other = products.find((x) => x.id === l.pick.other)
  if (!p || !v || (l.pick.other && !other)) return undefined
  const option = (key: string) => p.groups.flatMap((g) => g.options).find((o) => o.key === key)?.id, ids = { ...other?.offIds, ...p.offIds }
  const whole = (key: string | undefined, usual: string) => (key && key !== usual ? [{ key, portion: 'WHOLE' as const, intensity: 'NORMAL' as const }] : [])
  // Two halves keep their own sauces.
  const picked = [...whole(l.pick.crust, p.base.crust), ...(ownSauce(p, l.pick) ? whole(l.pick.sauce, p.base.sauce) : []), ...l.pick.choices].map((c) => ({ ...c, optionId: option(c.key) })), removed = l.pick.removed.map((k) => ids[k])
  if (picked.some((c) => !c.optionId) || removed.includes(undefined)) return undefined
  return {
    variantId: v.id, quantity: l.qty, choices: picked.map((c) => ({ optionId: c.optionId ?? '', quantity: 1, portion: c.portion, intensity: c.intensity })), removedIngredientIds: removed.filter((x) => x !== undefined),
    ...(l.note ? { note: l.note } : {}), ...(other ? { otherHalfProductId: other.id } : {}),
  }
}

/** +96181877217 is hard to read: +961 81 877 217. Numbers of other countries stay as they are. */
const phone = (n: string) => n.replace(/^\+961(\d{1,2})(\d{3})(\d{3})$/, '+961 $1 $2 $3')
/** The screens draw and check by these. The server's word on an ingredient counts, also for one that the staff added themselves. */
export function learnIngredients(list: { key: string; name: string; nameAr: string | null; kind: string; dietaryTags: string[]; allergens: string[] }[]) {
  for (const i of list) { const old = ingredients.get(i.key); ingredients.set(i.key, { key: i.key, name: old?.name ?? i.name, nameAr: old?.nameAr ?? i.nameAr ?? i.name, kind: i.kind || old?.kind || 'topping', tags: i.dietaryTags, allergens: i.allergens }) }
}
/** The groups of the menu as the restaurant set them, in its order. */
export function learnCategories(list: Pick<Schemas['Category'], 'slug' | 'name' | 'nameAr' | 'iconKey'>[]) {
  categories.splice(0, categories.length, ...list.map((c) => ({ slug: c.slug, name: both(c.name, c.nameAr), icon: categoryIcons.find((x) => x === c.iconKey) ?? 'slice' })))
}
/** 0 is Sunday, by the clock of the restaurant and not of the visitor. */
const dayIn = (now: number) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Beirut' }).format(now))

/** The answers of the server as a World for the pages that guests see. Orders, people and tables are not in it: guests may not read them. */
export function worldFromServer({ restaurant: r, branches, menu, theme, home }: ServerFacts, branchId: string, now = Date.now()): World {
  const b = branches.find((x) => x.id === branchId)
  if (!b) throw new Error(`No branch ${branchId}`)
  const seen = [...menu.products.flatMap((p) => p.ingredients), ...menu.groups.flatMap((g) => g.options.flatMap((o) => (o.ingredientKey ? [{ key: o.ingredientKey, name: o.name, nameAr: o.nameAr, kind: '', isAvailable: o.isAvailable, dietaryTags: o.dietaryTags, allergens: o.allergens }] : [])))]
  learnIngredients(seen)
  learnCategories(menu.categories)

  const blank = emptyWorld(), day = (n: number) => (b.hours ?? []).filter((h) => h.dayOfWeek === n).map((h): [number, number] => [h.opensMin, h.closesMin]), today = day(dayIn(now))
  const sections = home.sections.map((s): HomeSection => { const usual = builtInLook.sections.find((x) => x.type === s.type)?.title ?? ['', '']; return { type: s.type, on: s.isActive, title: s.title ? both(s.title, s.titleAr) : usual } })
  const { corners, ...colors } = theme.tokens, look = { tokens: { ...builtInLook.tokens, ...colors }, corners: corners === 'soft' ? 'soft' as const : 'round' as const, sections }
  return {
    ...blank, branch: b.id, branches: branches.map((x) => ({ id: x.id, name: both(x.name, x.nameAr), active: true })), parts: {},
    products: menu.products.map((p) => productFromServer(p, menu)), hidden: [], soldOut: [...new Set(seen.filter((i) => !i.isAvailable).map((i) => i.key))], soldOutProducts: menu.products.filter((p) => !p.card.isAvailable).map((p) => p.card.id),
    settings: {
      ...blank.settings, currency: r.currency, secondCurrency: r.cashCurrency ?? r.currency, rate: Number(r.exchangeRate?.rate ?? 0), taxMode: r.pricesIncludeTax === false ? 'ADDED' : 'INCLUDED', taxPercent: r.taxPercent ?? 0,
      codLimitMinor: b.codLimitMinor ?? 0, deliveryFeeMinor: b.deliveryFeeMinor ?? 0, minOrderMinor: b.minOrderMinor ?? 0, prepMin: b.prepMinutes ?? blank.settings.prepMin, latitude: b.latitude, longitude: b.longitude, deliveryKm: b.deliveryKm ?? 0, paused: b.isPaused,
      whishQr: b.paymentMethods?.includes('WHISH_QR') ?? false, whishQrText: '', payTable: r.payAtTable ?? 'END', openHour: (today[0]?.[0] ?? 0) / 60, closeHour: (today.at(-1)?.[1] ?? 0) / 60,
      contactPhone: phone(b.phone), contactEmail: b.email ?? r.supportEmail, addressEn: b.addressLine, addressAr: b.addressLineAr ?? '',
    },
    hours: { openNow: b.isOpenNow, today, everyDay: Array.from({ length: 7 }, (_, n) => day(n)).every((d) => JSON.stringify(d) === JSON.stringify(today)) },
    // The server only names a banner while its offer runs.
    tables: [], plan: { ...blank.plan, floors: [] }, roles: [], staff: [], promos: [], look: { draft: look, live: look, past: [] },
  }
}
