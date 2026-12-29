import { halalFor, type Product } from '@hbz/fixtures'
import { matches } from '@hbz/shared'

export type Wanted = { halal?: boolean; veggie?: boolean; spicy?: boolean; category?: string; query?: string }
export const onlyWanted = (all: Product[], f: Wanted) => all.filter((p) =>
  (!f.category || p.category === f.category) && matches(f.query ?? '', ...p.name, ...p.description)
  && (!f.halal || halalFor(p).status === 'HALAL')
  && (!f.veggie || p.tags.includes('vegetarian') || p.tags.includes('vegan'))
  && (!f.spicy || p.spice > 0))
