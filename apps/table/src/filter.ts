import { contentsOf, halalFor, ingredient, type Product } from '@hbz/fixtures'
import { matches } from '@hbz/shared'

export type Wanted = { halal?: boolean; veggie?: boolean; spicy?: boolean; /** Its smallest size costs this or less. */ under?: number; category?: string; query?: string }
/** Found by its name comes before found by what is in it. */
export const onlyWanted = (all: Product[], f: Wanted) => all.filter((p) =>
  (!f.category || p.category === f.category) && matches(f.query ?? '', ...p.name, ...p.description, ...contentsOf(p).flatMap((k) => [ingredient(k).name, ingredient(k).nameAr]))
  && (!f.halal || halalFor(p).status === 'HALAL')
  && (!f.veggie || p.tags.includes('vegetarian') || p.tags.includes('vegan'))
  && (!f.spicy || p.spice > 0)
  && (!f.under || Math.min(...p.variants.map((v) => v.priceMinor)) <= f.under)).sort((a, b) => (f.query ? Number(matches(f.query, ...b.name)) - Number(matches(f.query, ...a.name)) : 0))
