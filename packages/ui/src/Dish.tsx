import { dishOf } from '@hbz/pizza'
import { sketchOf, type Product } from '@hbz/fixtures'
import { DishArt } from './PizzaArt'

/** Sides, dips and drinks: the painted picture, or a simple drawing until there is one. */
export function Dish({ product: p }: { product: Pick<Product, 'slug' | 'kind'> }) {
  if (dishOf(p.slug)) return <DishArt slug={p.slug} />
  return <svg className="ui-pizza" viewBox="-6 -6 60 60" aria-hidden="true">{sketchOf(p).map(([d, fill]) => <path key={d} d={d} style={{ fill: `var(--${fill.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())})` }} />)}</svg>
}
