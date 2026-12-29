import type { HomeSection } from '../../generated/prisma/client.ts'
import type { answersOf } from './menu.ts'

/** `config.productIds` says what stands in a section: chosen by the staff, or worked out here. */
export function homeOf({ products, categories }: Pick<ReturnType<typeof answersOf>, 'products' | 'categories'>, rows: HomeSection[]) {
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
