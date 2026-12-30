import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { branchName, learnCategories, learnIngredients, newId, productFromServer, type Product, type World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'

const LIMITS = { crust: [1, 1], sauce: [1, 1], cheese: [0, 3], topping: [0, 6], extra: [0, 4] } as const

/** The menu page on the server. */
export function menuSource(): Source {
  let ingredients: Schemas['Ingredient'][] = [], categories: Schemas['Category'][] = [], rows = new Map<string, Schemas['StaffProduct']>()
  /** What this window saved itself: the old version and the one it became. A half-finished save can then be tried again. */
  const became = new Map<string, string>()
  /** A new dish that is saved in steps: its id on this screen and on the server. */
  const born = new Map<string, Schemas['StaffProduct']>()
  const seen = (r: Schemas['StaffProduct'], before?: string) => { if (before && before !== r.updatedAt) became.set(before, r.updatedAt); return r }
  const latest = (v?: string) => { let x = v; while (x && became.has(x)) x = became.get(x); return x }
  const word = (x: string) => x.trim()

  /** Without what the screen does not change, the server keeps what it has. */
  function input(p: Product): Schemas['ProductInput'] {
    const made = p.base.crust && !p.base.split, need = (key: string) => { const i = ingredients.find((x) => x.key === key); if (!i) throw new ApiError('VALIDATION_FAILED', 422, `The server has no ingredient ${key}`); return i.id }
    // A dish may be in several. They stay unless somebody chose another one here.
    const category = rows.get(p.id)?.product.card.categoryIds.some((id) => categories.find((c) => c.id === id)?.slug === p.category) ? undefined : categories.find((c) => c.slug === p.category)
    return {
      name: word(p.name[0]), nameAr: word(p.name[1]), description: word(p.description[0]), descriptionAr: word(p.description[1]), kind: p.kind, spiceLevel: p.spice, ...(category ? { categoryIds: [category.id] } : {}),
      ...(made ? {
        dietaryTags: p.tags, allergens: p.allergens, ingredientTags: p.base.toppings.slice(0, 8),
        ingredients: [...[p.base.crust, p.base.sauce].filter(Boolean).map((k) => ({ ingredientId: need(k), isRemovable: false })), ...[...p.base.cheese, ...p.base.toppings].map((k) => ({ ingredientId: need(k) }))],
      } : {}),
    }
  }
  const sizes = (p: Product, isNew: boolean): Schemas['VariantList'] => ({ items: p.variants.map((v) => ({ ...(isNew ? {} : { id: v.id }), code: v.code, name: v.name[0], nameAr: v.name[1], ...(v.sizeLabel ? { sizeLabel: v.sizeLabel } : {}), priceMinor: v.priceMinor, visualScale: v.visualScale, isDefault: v.isDefault })) })
  const prices = (p: { variants: { code: string; priceMinor: number }[] }) => p.variants.map((v) => `${v.code} ${v.priceMinor}`).join()

  /** What guests may change on a pizza: crust, sauce, extra cheese, toppings, finishing touches. */
  async function choices(path: { id: string }) {
    const { items: groups } = await api.get('/staff/option-groups')
    seen(await api.put('/staff/products/{id}/groups', { path, body: { items: Object.entries(LIMITS).flatMap(([key, [minSelect, maxSelect]]) => { const g = groups.find((x) => x.key === key); return g ? [{ groupId: g.id, minSelect, maxSelect }] : [] }) } }))
  }
  async function save(p: Product, mayPrice: boolean) {
    const old = rows.get(p.id)
    if (old) {
      const before = latest(p.version), path = { id: p.id }, saved = seen(await api.patch('/staff/products/{id}', { path, body: { ...input(p), ...(before ? { updatedAt: before } : {}) } }), before)
      if (mayPrice && prices(p) !== prices(old.product)) seen(await api.put('/staff/products/{id}/variants', { path, body: sizes(p, !old.product.variants.length) }), saved.updatedAt)
      if (p.base.crust && !old.product.groups.length) await choices(path)
      return
    }
    // Guests see it only after the last step. When a step fails, the next try goes on with the same dish.
    const made = born.get(p.id) ?? await api.post('/staff/products', { body: { ...input(p), allowsHalves: p.kind === 'PIZZA' } }), path = { id: made.product.card.id }
    born.set(p.id, made)
    await choices(path)
    if (mayPrice) await api.put('/staff/products/{id}/variants', { path, body: sizes(p, true) })
    await api.patch('/staff/products/{id}', { path, body: { ...input(p), isActive: mayPrice } })
    born.delete(p.id)
  }

  /** Three sizes to fill in, for a dish that has no price yet. Without prices guests do not see it. */
  const unpriced = (): Product['variants'] => ([['S', 'Small', 'صغير', '10"', 0.88], ['M', 'Medium', 'وسط', '12"', 1], ['L', 'Large', 'كبير', '14"', 1.12]] as const).map(([code, en, ar, sizeLabel, visualScale]) => ({ id: newId(), code, name: [en, ar], sizeLabel, priceMinor: 0, visualScale, isDefault: code === 'M' }))
  const shown = (p: Product): Product => (p.variants.length ? p : { ...p, variants: p.base.crust ? unpriced() : unpriced().slice(1, 2).map((v) => ({ ...v, code: 'ONE', name: ['Regular', 'عادي'], sizeLabel: null })) })

  let mayPrice = false
  return {
    async load(w: World, signal) {
      const me = await api.get('/staff/me', { signal }), branches = (await api.get('/branches', { signal })).items
      mayPrice = me.permissions.includes('menu.price')
      const branchId = (branches.find((b) => b.name === branchName(w)[0] && me.branchIds.includes(b.id))?.id ?? me.branchIds[0]) as string
      const all: Schemas['StaffProduct'][] = [], page = async (cursor?: string): Promise<void> => { const r = await api.get('/staff/products', { query: { branchId, limit: 100, ...(cursor ? { cursor } : {}) }, signal }); all.push(...r.items); if (r.nextCursor) await page(r.nextCursor) }
      const [stock, kinds] = await Promise.all([api.get('/staff/ingredients', { query: { branchId }, signal }), api.get('/staff/categories', { signal }), page()])
      ingredients = stock.items; categories = kinds.items; rows = new Map(all.map((r) => [r.product.card.id, r]))
      learnIngredients(ingredients); learnCategories(categories)
      return {
        products: all.map((r) => ({ ...shown(productFromServer(r.product, { categories, groups: r.product.groups }, true)), version: r.updatedAt })), hidden: all.filter((r) => !r.isActive).map((r) => r.product.card.id),
        soldOut: ingredients.filter((i) => !i.isAvailable).map((i) => i.key), soldOutProducts: all.filter((r) => !r.product.card.isAvailable).map((r) => r.product.card.id),
      }
    },
    async change(a) {
      if (a.type === 'product.save') return save(a.product, mayPrice)
      if (a.type === 'product.show') {
        const r = rows.get(a.productId)
        if (!r) throw new ApiError('NOT_FOUND', 404, 'Not in the list')
        const { card, description, kind } = r.product
        seen(await api.patch('/staff/products/{id}', { path: { id: a.productId }, body: { name: card.name, description, kind, isActive: a.on } }), r.updatedAt)
        return
      }
      if (a.type === 'catalogue.import') { await api.post('/staff/catalogue/import', { body: { pizzaNames: a.names }, key: crypto.randomUUID() }); return }
      throw new Error(`The menu page cannot send ${a.type}`)
    },
  }
}
