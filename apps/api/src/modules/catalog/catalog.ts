import { Controller, Header, Inject } from '@nestjs/common'
import { matches } from '../../../../../packages/shared/src/lang.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input } from '../../http.ts'
import { make, type Choice } from '../customization/customization.rules.ts'
import { unitPrice } from '../pricing/pricing.rules.ts'
import { PublicUrl } from '../users/users.ts'
import { answersOf, readMenu, withGroups, type Dish, type Menu } from './menu.ts'
import { after, fromCursor, toCursor, type Place } from './pages.ts'

/** A dish that ran out must be gone everywhere within 5 seconds (AC-13). After 1.5 seconds the menu is read again while guests still get the old one; after 3.5 they wait for the new one. */
const FRESH_MS = 1_500, OLD_MS = 3_500

type Answers = ReturnType<typeof answersOf>
type Kept = { at: number; menu: Promise<{ menu: Menu; answers: Answers }> }
type Search = { branchId?: string; q?: string; category?: string; dietary?: string; maxSpice?: number; maxPriceMinor?: number; cursor?: string; limit?: number }
/** Who eats no meat may also eat what is vegan. */
const fits = (d: Dish, wish: string) => wish === 'halal' ? d.isHalal : d.row.dietaryTags.includes(wish) || (wish === 'vegetarian' && d.row.dietaryTags.includes('vegan'))

/** Everything about food that anybody may read. */
export class Catalog {
  private readonly db: Database
  private readonly files: string
  private readonly kept = new Map<string, Kept>()
  private readonly reading = new Map<string, Kept>()
  constructor(db: Database, address: PublicUrl) { this.db = db; this.files = address.url }

  /** Many guests at once ask the database only once. */
  private fresh(branchId?: string) {
    const key = branchId ?? '', old = this.kept.get(key), at = Date.now(), age = old ? at - old.at : Infinity
    if (old && age < FRESH_MS) return old.menu
    let next = this.reading.get(key)
    if (!next) {
      const made: Kept = { at, menu: readMenu(this.db.q, branchId, new Date(at)).then((m) => ({ menu: m, answers: answersOf(m, this.files) })) }
      this.reading.set(key, next = made)
      // Only what was read well is kept: no error, and no branch that does not exist or was hidden.
      made.menu.then(() => this.kept.set(key, made), () => this.kept.delete(key)).finally(() => this.reading.delete(key))
    }
    return old && age < OLD_MS ? old.menu : next.menu
  }

  async menu({ query }: Input) {
    const branchId = String(query['branchId']), { version, categories, products, groups } = (await this.fresh(branchId)).answers
    return { branchId, version, categories, products, groups }
  }
  async categories() { return { items: (await this.fresh()).answers.categories } }
  async product({ params, query }: Input) {
    const { products, optionGroups } = (await this.fresh(query['branchId'] as string | undefined)).answers, p = products.find((x) => x.card.slug === params['slug'])
    if (!p) throw new DomainError('NOT_FOUND')
    return withGroups(p, optionGroups)
  }

  /** The same search as on the screens: أ إ آ ا are one letter, ة is ه, marks do not count, and one wrong letter is forgiven. */
  async products({ query }: Input) {
    const { branchId, q = '', category, dietary, maxSpice = 3, maxPriceMinor = Infinity, cursor, limit = 20 } = query as Search, from = cursor === undefined ? undefined : fromCursor(cursor)
    const { menu, answers } = await this.fresh(branchId), only = category === undefined ? undefined : menu.categories.find((c) => c.slug === category || c.id === category)?.id ?? ''
    const hits = menu.dishes.flatMap((d, i) => {
      const { row: p } = d, card = answers.products[i]?.card
      if (!card || p.spiceLevel > maxSpice || card.fromPriceMinor > maxPriceMinor || (only !== undefined && !card.categoryIds.includes(only)) || (dietary && !fits(d, dietary))) return []
      const byName = matches(q, p.name, p.nameAr ?? '')
      if (!byName && !matches(q, p.name, p.nameAr ?? '', p.description, p.descriptionAr ?? '', ...p.ingredients.flatMap((x) => [x.ingredient.name, x.ingredient.nameAr ?? '']))) return []
      return [{ card, place: [byName ? 0 : 1, p.sortOrder, p.id] satisfies Place }]
    }).sort((a, b) => after(a.place, b.place)).filter((x) => !from || after(x.place, from) > 0)
    const page = hits.slice(0, limit), last = page.at(-1)
    return { items: page.map((x) => x.card), nextCursor: last && hits.length > limit ? toCursor(last.place) : null }
  }

  /** `config.productIds` says what stands in a section: chosen by the staff, or worked out here. */
  async home({ query }: Input) {
    const [{ answers: { products, categories } }, rows] = await Promise.all([this.fresh(query['branchId'] as string | undefined), this.db.q.homeSection.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })])
    const cards = products.map((p) => p.card), pizzas = products.filter((p) => p.kind === 'PIZZA' && p.card.isAvailable).map((p) => p.card)
    const best = pizzas.toSorted((a, b) => Number(b.badge === 'Best seller') - Number(a.badge === 'Best seller') || b.ratingCount - a.ratingCount).slice(0, 8), hero = pizzas.filter((p) => p.badge === 'New')
    const used = new Set<string>(), sections = rows.map(({ id, type, title, titleAr, config: raw, isActive }) => {
      const config = (raw ?? {}) as Record<string, unknown>, chosen = Array.isArray(config['productIds']) ? config['productIds'] : undefined, group = categories.find((c) => c.slug === config['category'])?.id
      const own = chosen ? chosen.flatMap((x) => cards.find((c) => c.id === x) ?? []) : type === 'best' ? best : type === 'hero' ? (hero.length ? hero : best).slice(0, 1) : type === 'collection' && group ? pizzas.filter((p) => p.categoryIds.includes(group)) : undefined
      own?.forEach((c) => used.add(c.id))
      return { id, type, ...(title === null ? {} : { title }), ...(titleAr === null ? {} : { titleAr }), config: own ? { ...config, productIds: own.map((c) => c.id) } : config, isActive }
    })
    return { sections, products: cards.filter((c) => used.has(c.id)) }
  }

  /** What one dish costs as chosen, before it is in the basket. The basket and the order work it out again. */
  async price({ body }: Input<{ branchId: string; variantId: string; choices: (Pick<Choice, 'optionId'> & Partial<Choice>)[]; otherHalfProductId?: string; removedIngredientIds?: string[] }>) {
    const { dishes, gone } = (await this.fresh(body.branchId)).menu
    const dish = dishes.find((d) => d.row.variants.some((v) => v.id === body.variantId)), size = dish?.row.variants.find((v) => v.id === body.variantId), other = body.otherHalfProductId === undefined ? undefined : dishes.find((d) => d.row.id === body.otherHalfProductId)
    if (!dish || !size || (body.otherHalfProductId !== undefined && !other)) throw new DomainError('NOT_FOUND')
    const otherSize = other?.row.variants.find((v) => v.code === size.code)
    if (other && !otherSize) throw new DomainError('OPTION_RULE_VIOLATED', { otherHalfProductId: other.row.id, size: size.code })
    const choices = body.choices.map((c): Choice => ({ quantity: 1, portion: 'WHOLE', intensity: 'NORMAL', ...c })), off = new Set(dish.rule.groups.flatMap((g) => g.options.filter((o) => !o.isAvailable).map((o) => o.id)))
    // What ran out is an answer here, not an error: the guest sees the price and that it cannot be had now.
    const { extras, ingredientIds, isHalal, containsHaram, allergens } = make({ ...dish.rule, groups: dish.rule.groups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, isAvailable: true })) })) }, { choices, removedIngredientIds: body.removedIngredientIds ?? [] }, other?.rule)
    return {
      unitPriceMinor: Number(unitPrice([size.priceMinor, otherSize?.priceMinor], extras)), isHalal, containsHaram, allergens,
      isAvailable: ![dish, other].some((d) => d?.isOff) && !choices.some((c) => off.has(c.optionId)) && !ingredientIds.some((i) => gone.has(i)),
    }
  }
}
Inject(Database)(Catalog, undefined, 0)
Inject(PublicUrl)(Catalog, undefined, 1)
Controller()(Catalog)
// Kept by the phone, but it asks each time; when nothing changed the answer is empty (304).
const ask = Header('Cache-Control', 'public, no-cache')
route(Catalog, 'menu', 'GET /menu', ask)
route(Catalog, 'categories', 'GET /categories', ask)
route(Catalog, 'products', 'GET /products', ask)
route(Catalog, 'product', 'GET /products/{slug}', ask)
route(Catalog, 'home', 'GET /home', ask)
route(Catalog, 'price', 'POST /menu/price')
