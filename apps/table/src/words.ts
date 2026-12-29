import { ingredient, type Pick, type Product } from '@hbz/fixtures'
import type { T, Text } from '@hbz/shared'

const name = (k: string, t: T) => t(ingredient(k).name, ingredient(k).nameAr)
/** One readable line of everything that differs from the menu. */
export function pickWords(p: Product, pick: Pick, t: T, tx: (x: Text) => string) {
  const v = p.variants.length > 1 ? p.variants.find((x) => x.code === pick.size) : undefined
  return [
    v && tx(v.name), pick.crust && name(pick.crust, t), pick.sauce && name(pick.sauce, t),
    ...pick.choices.map((c) => [c.intensity === 'LIGHT' ? t('light', 'خفيف') : c.intensity === 'EXTRA' ? t('extra', 'زيادة') : '', name(c.key, t), c.portion === 'LEFT' ? t('(left half)', '(النصف الأيسر)') : c.portion === 'RIGHT' ? t('(right half)', '(النصف الأيمن)') : ''].filter(Boolean).join(' ')),
    ...pick.removed.map((k) => t('no ', 'بدون ') + name(k, t)),
  ].filter(Boolean).join(t(', ', '، '))
}
