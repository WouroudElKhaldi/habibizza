import type { ArtName } from './art-names'
import { hash, rng, spots, type Side } from './geometry'
import { isTopping, layerOrder, toppings, type ToppingArt, type ToppingKey } from './toppings'

export type Amount = 'LIGHT' | 'NORMAL' | 'EXTRA'
export type SceneTopping = { key: string; side: Side; amount?: Amount }
/** The one model of a pizza. Menu, builder, basket, kitchen and tracking all draw from it. */
export type PizzaScene = {
  id: string
  crust?: string
  sauce: { key: string; side: Side }[]
  cheese: { key: string; side: Side; amount?: Amount }[]
  toppings: SceneTopping[]
}
/** One picture, `u` wide, centred on 0,0. Coordinates: the pizza is a circle of radius 100. */
export type Prim = { img: ArtName; u: number; a?: number }
export type Clipped = { side: Side; prims: Prim[] }
export type Piece = { x: number; y: number; a: number; s: number; prims: Prim[] }
export type PieceLayer = { key: ToppingKey; side: Side; pieces: Piece[] }
export type PizzaLayers = { dough: Prim[]; doughBaked: Prim[]; sauce: Clipped[]; cheese: Clipped[]; cheeseBaked: Clipped[]; toppings: PieceLayer[] }

/** The whole pizza picture is this wide. */
export const VIEW = 216
/** Turned copies of every piece. Each is lit from the top left, so a piece may only turn a little more. */
const VARIANTS = 6
/** Rim width, the same numbers as in render/base.mjs. */
const rims = { 'classic-hand-tossed': 12, 'thin-and-crispy': 7.5, 'neapolitan-soft': 16, 'manakish-dough': 10, 'whole-wheat': 11, 'gluten-free': 8.5, 'charcoal-black-dough': 12 } as const
const sauces = ['tomato-sauce', 'san-marzano-crushed', 'spicy-arrabbiata', 'vodka-sauce', 'barbecue', 'garlic-olive-oil', 'white-cream-sauce', 'toum-garlic-sauce', 'basil-pesto', 'muhammara', 'zaatar-and-olive-oil', 'pomegranate-molasses', 'chocolate-hazelnut-spread'] as const
const cheeses = ['mozzarella', 'fior-di-latte', 'akkawi', 'cheddar', 'fontina', 'vegan-mozzarella'] as const
type Crust = keyof typeof rims; type Sauce = (typeof sauces)[number]; type Cheese = (typeof cheeses)[number]
const isCrust = (k: string): k is Crust => Object.hasOwn(rims, k)
const isSauce = (k: string): k is Sauce => (sauces as readonly string[]).includes(k)
const isCheese = (k: string): k is Cheese => (cheeses as readonly string[]).includes(k)

/** Small picture of one ingredient, for buttons and lists. Nothing for things we did not draw. */
export const iconOf = (k: string): ArtName | undefined => (isCrust(k) || isSauce(k) || isCheese(k) || isTopping(k) ? `icon/${k}` : undefined)

const memo = new Map<string, PizzaLayers>()
export function layersOf(scene: PizzaScene): PizzaLayers {
  const key = JSON.stringify(scene)
  const hit = memo.get(key)
  if (hit) return hit
  const made = build(scene)
  if (memo.size > 60) memo.delete(memo.keys().next().value ?? '')
  memo.set(key, made)
  return made
}

function build(scene: PizzaScene): PizzaLayers {
  const seed = hash(scene.id), crust: Crust = scene.crust && isCrust(scene.crust) ? scene.crust : 'classic-hand-tossed', edge = 98.4 - rims[crust]
  // Sauce and cheese are drawn for a hole of 88: fit them to this crust.
  const sauceU = (VIEW * (edge + 2.5)) / 88.5, cheeseU = (VIEW * (edge + 1)) / 88
  const sauce = scene.sauce.map(({ key, side }): Clipped => ({ side, prims: [{ img: `sauce/${isSauce(key) ? key : 'tomato-sauce'}`, u: sauceU }] }))
  const melted = (baked: boolean) => scene.cheese.flatMap(({ key, side, amount }): Clipped[] => {
    if (!isCheese(key)) { if (isTopping(key)) return []; key = 'mozzarella' }
    const k = key as Cheese
    if (!baked) return [{ side, prims: [{ img: `cheeseraw/${k}`, u: cheeseU }] }]
    if (amount === 'LIGHT') return [{ side, prims: [k === 'fior-di-latte' ? { img: 'cheese/fior-di-latte', u: cheeseU * 0.82 } : { img: `light/${k}`, u: cheeseU }] }]
    return [{ side, prims: [...(amount === 'EXTRA' ? [{ img: `cheese/${k}` as const, u: cheeseU, a: 137 }] : []), { img: `cheese/${k}`, u: cheeseU }] }]
  })

  // Cheeses without a melted look (feta, halloumi…) lie on the pizza as pieces.
  const asPieces = scene.cheese.filter((x) => !isCheese(x.key) && isTopping(x.key))
  const layers = [...asPieces, ...scene.toppings].flatMap((t): PieceLayer[] => {
    const key = t.key
    if (!isTopping(key)) return []
    const art: ToppingArt = toppings[key], r = rng(seed ^ hash(key))
    if (art.kind === 'drizzle') return [{ key, side: t.side, pieces: [{ x: 0, y: 0, a: 0, s: 1, prims: [{ img: `drizzle/${key as 'hot-honey' | 'toum-drizzle' | 'pomegranate-drizzle'}`, u: sauceU }] }] }]
    const factor = t.amount === 'LIGHT' ? 0.6 : t.amount === 'EXTRA' ? 1.5 : 1, crowd = scene.toppings.length > 5 ? 0.8 : 1
    const count = Math.max(1, Math.round(art.count * factor * crowd * (t.side === 'WHOLE' ? 1 : 0.55)))
    const at = art.count === 1 ? [{ x: t.side === 'LEFT' ? -36 : t.side === 'RIGHT' ? 36 : 0, y: 0, a: 0 }] : spots(count, r, art.spread ?? edge - 11, t.side)
    const pieces = at.map((p): Piece => ({ x: p.x, y: p.y, a: (r() - 0.5) * 40, s: art.scale * (0.9 + r() * 0.2), prims: [{ img: `piece/${key}-${Math.floor(r() * VARIANTS)}` as ArtName, u: key === 'egg' ? 44 : 32 }] }))
    return [{ key, side: t.side, pieces: pieces.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)) }]
  })
  layers.sort((a, b) => layerOrder.indexOf(toppings[a.key].kind) - layerOrder.indexOf(toppings[b.key].kind))
  return { dough: [{ img: `raw/${crust}`, u: VIEW }], doughBaked: [{ img: `crust/${crust}`, u: VIEW }], sauce, cheese: melted(false), cheeseBaked: melted(true), toppings: layers }
}

/** Every picture this pizza needs. */
export function artOf(scene: PizzaScene, raw = true): ArtName[] {
  const l = layersOf(scene)
  return [...new Set([...(raw ? [...l.dough, ...l.cheese.flatMap((c) => c.prims)] : []), ...l.doughBaked, ...[...l.sauce, ...l.cheeseBaked].flatMap((c) => c.prims), ...l.toppings.flatMap((t) => t.pieces.flatMap((p) => p.prims))].map((p) => p.img))]
}

/** Two pizzas on one base. */
export function halves(id: string, left: PizzaScene, right: PizzaScene, crust?: string): PizzaScene {
  const take = <T extends { side: Side }>(list: T[], side: 'LEFT' | 'RIGHT') => list.filter((x) => x.side === 'WHOLE' || x.side === side).map((x) => ({ ...x, side }))
  return { id, crust: crust ?? left.crust, sauce: [...take(left.sauce, 'LEFT'), ...take(right.sauce, 'RIGHT')], cheese: [...take(left.cheese, 'LEFT'), ...take(right.cheese, 'RIGHT')], toppings: [...take(left.toppings, 'LEFT'), ...take(right.toppings, 'RIGHT')] }
}
