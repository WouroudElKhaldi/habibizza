import { useMemo } from 'react'
import { categories, contentsOf, halalFor, ingredient, lineAvailable, priceOf, sceneOf, visibleProducts, type Pick, type Product, type World } from '@hbz/fixtures'
import { matches, type Text } from '@hbz/shared'
import type { IconName } from '../ui/Icon'
import { useApp } from '../state/app'

export const defaultPick = (p: Product): Pick => {
  const v = p.variants.find((x) => x.isDefault) ?? p.variants[0]
  return { productId: p.id, size: v?.code ?? 'M', ...(p.base.crust ? { crust: p.base.crust } : {}), ...(p.base.sauce ? { sauce: p.base.sauce } : {}), choices: [], removed: [] }
}
export const isPizza = (p: Product) => !!p.base.crust
/** Where a dish opens: a pizza among its relatives, a side on its own page. */
export const productPage = (p: Product) => (isPizza(p) ? { pathname: '/pizza' as const, params: { id: p.id } } : { pathname: '/build/[id]' as const, params: { id: p.id } })
export const nameOf = (key: string): Text => { const i = ingredient(key); return [i.name, i.nameAr] }
/** Pork or alcohol in this ingredient, if any. */
export const haramIn = (key: string): 'pork' | 'alcohol' | undefined => { const tags = ingredient(key).tags; return tags.includes('contains-pork') ? 'pork' : tags.includes('contains-alcohol') ? 'alcohol' : undefined }
export const findProduct = (w: World, id?: string) => w.products.find((p) => p.id === id)
export const sceneFor = (w: World, pick: Pick) => { const p = findProduct(w, pick.productId); return p && isPizza(p) ? sceneOf(p, pick, findProduct(w, pick.other)) : undefined }
export const fromPrice = (w: World, p: Product) => Math.min(...p.variants.map((v) => priceOf(w, { ...defaultPick(p), size: v.code })))
export const soldOut = (w: World, p: Product) => w.demo.screen === 'soldout' || lineAvailable(w, defaultPick(p)).length > 0
export const meatFree = (p: Product) => p.tags.includes('vegetarian') || (isPizza(p) && contentsOf(p).every((k) => !['meat', 'poultry', 'seafood', 'fish'].includes(ingredient(k).kind)))

export type Filter = { category?: string; halal?: boolean; meatFree?: boolean; spicy?: boolean; under?: number; query?: string }
export function useProducts(f: Filter) {
  const { world } = useApp()
  const { category, halal, meatFree: green, spicy, under, query } = f
  return useMemo(() => visibleProducts(world).filter((p) =>
    (!category || p.category === category) && (!halal || halalFor(p).status === 'HALAL') && (!green || meatFree(p)) && (!spicy || p.spice > 0) && (!under || fromPrice(world, p) <= under)
    && (!query || matches(query, ...p.name, ...p.description, ...contentsOf(p).flatMap((k) => [...nameOf(k)])))), [world, category, halal, green, spicy, under, query])
}
export const categoryIcon = (slug: string) => (categories.find((c) => c.slug === slug)?.icon ?? 'slice') as IconName
/** The ingredient that made a search find this product, when its name did not. */
export const contentHit = (p: Product, query: string) => (matches(query, ...p.name) ? undefined : contentsOf(p).map(nameOf).find((n) => matches(query, ...n)))
