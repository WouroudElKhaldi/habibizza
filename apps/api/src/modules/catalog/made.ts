import { DomainError } from '../../errors.ts'
import { make, type Choice } from '../customization/customization.rules.ts'
import { unitPrice } from '../pricing/pricing.rules.ts'
import type { Menu } from './menu.ts'

/** A dish as somebody asks for it: for its price, for the basket and for an order typed by the staff. */
export type Asked = { variantId: string; choices: readonly (Pick<Choice, 'optionId'> & Partial<Choice>)[]; otherHalfProductId?: string | null | undefined; removedIngredientIds?: readonly string[] | undefined }

const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
/** The same wish always looks the same: in one order, and the same thing on both halves is on the whole pizza. */
export function tidy(a: Asked) {
  const choices = a.choices.map((c): Choice => ({ optionId: c.optionId, quantity: c.quantity ?? 1, portion: c.portion ?? 'WHOLE', intensity: c.intensity ?? 'NORMAL' })), whole = choices.flatMap((c): Choice[] => {
    const all = choices.filter((x) => x.optionId === c.optionId), [x, y] = all
    if (all.length !== 2 || !x || !y || x.portion === y.portion || all.some((o) => o.portion === 'WHOLE') || x.quantity !== y.quantity || x.intensity !== y.intensity) return [c]
    return c === x ? [{ ...c, portion: 'WHOLE' }] : []
  })
  return { choices: whole.sort((x, y) => text(x.optionId, y.optionId) || text(x.portion, y.portion)), removedIngredientIds: [...new Set(a.removedIngredientIds)].sort() }
}

/** Price, allergens and halal of a dish as asked. What ran out is an answer here, not an error: the guest sees the price and that it cannot be had now. */
export function cost({ dishes, gone, groups }: Pick<Menu, 'dishes' | 'gone' | 'groups'>, asked: Asked) {
  const dish = dishes.find((d) => d.row.variants.some((v) => v.id === asked.variantId)), size = dish?.row.variants.find((v) => v.id === asked.variantId), other = asked.otherHalfProductId ? dishes.find((d) => d.row.id === asked.otherHalfProductId) : undefined
  if (!dish || !size || (asked.otherHalfProductId && !other)) throw new DomainError('NOT_FOUND')
  const otherSize = other?.row.variants.find((v) => v.code === size.code)
  if (other && !otherSize) throw new DomainError('OPTION_RULE_VIOLATED', { otherHalfProductId: other.row.id, size: size.code })
  const wish = tidy(asked), both = other ? [dish, other] : [dish], off = new Set(dish.rule.groups.flatMap((g) => g.options.filter((o) => !o.isAvailable).map((o) => o.id)))
  const made = make({ ...dish.rule, groups: dish.rule.groups.map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, isAvailable: true })) })) }, wish, other?.rule)
  /** What is not there now, by name: the dish itself, or what is on it. */
  const missing = [
    ...both.filter((d) => d.isOff || !d.row.isActive).map((d) => d.row), ...both.flatMap((d) => d.row.ingredients).map((x) => x.ingredient).filter((i) => gone.has(i.id) && made.ingredientIds.includes(i.id)),
    ...dish.rule.groups.flatMap((g) => groups.get(g.id)?.row.options ?? []).filter((o) => off.has(o.id) && wish.choices.some((c) => c.optionId === o.id)),
  ].map(({ name, nameAr }) => ({ name, nameAr }))
  return {
    ...made, dish, size, other, wish, basePriceMinor: unitPrice([size.priceMinor, otherSize?.priceMinor], []), unitPriceMinor: unitPrice([size.priceMinor, otherSize?.priceMinor], made.extras),
    isAvailable: !missing.length, missing: missing.filter((m, i) => missing.findIndex((x) => x.name === m.name) === i),
  }
}
