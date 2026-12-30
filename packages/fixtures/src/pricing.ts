// DEMO calculator, only for show (design-first rule 5). The server gets its own, tested engine in Phase 11.
import type { Text } from '@hbz/shared'
import { ingredient, optionCatalog, ownSauce, type GroupKey, type Pick, type Product } from './menu'
import type { Fulfilment, Line, Promo, Quote, World } from './types'

const find = (w: World, id?: string) => w.products.find((p) => p.id === id)
const optionPrice = (group: GroupKey, key: string) => optionCatalog[group].find(([k]) => k === key)?.[1] ?? 0
const choicePrice = (key: string) => (['cheese', 'topping', 'extra'] as const).reduce((v, g) => v || optionPrice(g, key), 0)

/** Unit price of one pizza as chosen (BR-03, BR-04, BR-08). */
export function priceOf(w: World, pick: Pick): number {
  const p = find(w, pick.productId)
  if (!p) return 0
  const size = (q: Product) => (q.variants.find((v) => v.code === pick.size) ?? q.variants[0])?.priceMinor ?? 0
  const other = find(w, pick.other)
  let sum = other ? Math.max(size(p), size(other)) : size(p)
  if (pick.crust && pick.crust !== p.base.crust) sum += optionPrice('crust', pick.crust)
  if (pick.sauce && ownSauce(p, pick) && pick.sauce !== p.base.sauce) sum += optionPrice('sauce', pick.sauce)
  for (const c of pick.choices) {
    const full = choicePrice(c.key) * (c.intensity === 'EXTRA' ? 2 : 1)
    sum += c.portion === 'WHOLE' ? full : Math.ceil(full / 2)
  }
  return sum
}

/** Short lines under the name: size is separate, crust and sauce only when changed. */
export function lineLabels(w: World, pick: Pick): Text[] {
  const p = find(w, pick.productId)
  if (!p) return []
  const out: Text[] = []
  const other = find(w, pick.other)
  if (other) out.push([`Half ${p.name[0]}, half ${other.name[0]}`, `نصف ${p.name[1]} ونصف ${other.name[1]}`])
  const name = (k: string): Text => { const i = ingredient(k); return [i.name, i.nameAr] }
  if (pick.crust && pick.crust !== p.base.crust) out.push(name(pick.crust))
  if (pick.sauce && ownSauce(p, pick) && pick.sauce !== p.base.sauce) out.push(name(pick.sauce))
  for (const c of pick.choices) {
    const n = name(c.key)
    const amount: Text = c.intensity === 'EXTRA' ? [' ×2', ' ×2'] : c.intensity === 'LIGHT' ? [' (light)', ' (خفيف)'] : ['', '']
    const side: Text = c.portion === 'LEFT' ? [', left half', '، النصف الأيسر'] : c.portion === 'RIGHT' ? [', right half', '، النصف الأيمن'] : ['', '']
    out.push([`+ ${n[0]}${amount[0]}${side[0]}`, `+ ${n[1]}${amount[1]}${side[1]}`])
  }
  return out
}

const promoValue = (p: Promo, subtotal: number) => (p.type === 'PERCENTAGE' ? Math.floor((subtotal * p.value) / 100 + 0.5) : p.type === 'FIXED_AMOUNT' ? p.value : 0)
const usable = (p: Promo, subtotal: number) => p.active && subtotal >= p.minSubtotalMinor && (p.limit === undefined || (p.used ?? 0) < p.limit)
/** What the dishes cost after these offers, one after the other: a percentage counts on what is left. */
const after = (list: Promo[], subtotal: number) => list.reduce((left, p) => left - Math.min(left, promoValue(p, left)), subtotal)
/** One code plus one automatic offer, in the order that is best for the guest (BR-07). `fee`: what free delivery is worth here. */
export function bestPromo(w: World, subtotal: number, code?: string, fee = 0) {
  const byCode = code ? w.promos.find((p) => p.code?.toLowerCase() === code.trim().toLowerCase()) : undefined
  const mine = byCode && usable(byCode, subtotal) ? [byCode] : [], auto = w.promos.filter((p) => !p.code && usable(p, subtotal))
  const cost = (l: Promo[]) => after(l, subtotal) + (l.some((p) => p.type === 'FREE_DELIVERY') ? 0 : fee)
  const list = [mine, ...auto.flatMap((a) => (mine.length ? [[...mine, a], [a, ...mine]] : [[a]]))].reduce((best, l) => (cost(l) < cost(best) ? l : best))
  return { list, codeOk: !code || (!!byCode && usable(byCode, subtotal)), needMinor: byCode && subtotal < byCode.minSubtotalMinor ? byCode.minSubtotalMinor - subtotal : 0 }
}

export function quoteLines(w: World, lines: Line[], o: { fulfilment: Fulfilment; tipMinor?: number; code?: string }): Quote {
  const s = w.settings
  const subtotal = lines.reduce((sum, l) => sum + priceOf(w, l.pick) * l.qty, 0)
  const promos = bestPromo(w, subtotal, o.fulfilment === 'DINE_IN' ? undefined : o.code, o.fulfilment === 'DELIVERY' && lines.length ? s.deliveryFeeMinor : 0).list
  const discount = subtotal - after(promos, subtotal)
  const delivery = o.fulfilment === 'DELIVERY' && lines.length && !promos.some((p) => p.type === 'FREE_DELIVERY') ? s.deliveryFeeMinor : 0
  const service = o.fulfilment === 'DINE_IN' ? Math.round(((subtotal - discount) * s.servicePercent) / 100) : 0
  const base = subtotal - discount + delivery + service
  const added = s.taxMode === 'ADDED' ? Math.round((base * s.taxPercent) / 100) : 0
  const included = s.taxMode === 'INCLUDED' ? Math.round((base * s.taxPercent) / (100 + s.taxPercent)) : 0
  const tip = o.tipMinor ?? 0
  return { subtotalMinor: subtotal, discountMinor: discount, deliveryFeeMinor: delivery, serviceChargeMinor: service, taxMinor: added, taxIncludedMinor: included, tipMinor: tip, totalMinor: base + added + tip, currency: s.currency }
}
