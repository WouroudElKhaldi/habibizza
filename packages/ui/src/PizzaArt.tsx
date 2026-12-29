import { dishOf, iconOf, still, stillNow, type ArtName, type PizzaScene } from '@hbz/pizza'
import { useEffect, useState } from 'react'

/** The artwork lies in the public folder of each web app (written by packages/pizza/render/make.mjs). */
export const artUrl = (name: ArtName) => `/pizza/${name}.webp`

/** One painted picture, so a menu full of pizzas adds no thousands of nodes. It never mirrors in Arabic. */
export function PizzaArt({ scene, label = '', scale = 1, className = '', px = 380 }: { scene: PizzaScene; label?: string; scale?: number; className?: string; px?: number }) {
  const key = JSON.stringify(scene)
  // The pizza before stays until the new one is painted: no flash while building.
  const [made, set] = useState<string | undefined>(undefined)
  useEffect(() => {
    let on = true
    const now = JSON.parse(key) as PizzaScene, ready = stillNow(now, px)
    if (ready) set(ready)
    else still(now, px, artUrl).then((u) => { if (on) set(u) }, () => undefined)
    return () => { on = false }
  }, [key, px])
  // eslint-disable-next-line @next/next/no-img-element -- painted in the browser, nothing to optimise
  return <img className={`ui-pizza ${className}`} src={made ?? empty} alt={label} draggable={false} style={{ scale: String(scale) }} />
}
const empty = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-108 -108 216 216"><circle r="98" fill="#D9A766" fill-opacity=".28"/></svg>')

export function IngredientArt({ id }: { id: string }) {
  const name = iconOf(id)
  return name ? <img className="ui-ingredient" src={artUrl(name)} alt="" width={40} height={40} loading="lazy" draggable={false} /> : null
}

/** Sides, dips and drinks. A dish without a drawing gets a plain plate. */
export function DishArt({ slug }: { slug: string }) {
  const name = dishOf(slug)
  return <img className="ui-pizza" src={name ? artUrl(name) : empty} alt="" draggable={false} />
}
