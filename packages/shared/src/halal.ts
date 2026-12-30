import type { Text } from './lang'

/** `because` empty: nobody has confirmed it. */
export type Halal = { status: 'HALAL' } | { status: 'NOT_HALAL'; because: ('pork' | 'alcohol')[] }

/** One doubtful ingredient is enough. Works on the tags of everything that is on the pizza right now. */
export function halalOf(tagLists: readonly (readonly string[])[]): Halal {
  const has = (t: string) => tagLists.some((tags) => tags.includes(t))
  const because = [...(has('contains-pork') ? (['pork'] as const) : []), ...(has('contains-alcohol') ? (['alcohol'] as const) : [])]
  // Some things need the word of a scholar (marshmallow, for example). Until then: no mark, and no reason either.
  return because.length || has('religious-review') ? { status: 'NOT_HALAL', because } : { status: 'HALAL' }
}
export function halalLabel(h: Halal): Text {
  if (h.status === 'HALAL') return ['Halal', 'حلال']
  if (!h.because.length) return ['Not confirmed as halal', 'لم يُؤكَّد أنه حلال']
  if (h.because.length === 2) return ['Not halal · pork and alcohol', 'غير حلال · لحم خنزير وكحول']
  return h.because[0] === 'pork' ? ['Not halal · contains pork', 'غير حلال · يحتوي على لحم خنزير'] : ['Not halal · contains alcohol', 'غير حلال · يحتوي على كحول']
}
export function halalShort(h: Halal): Text {
  if (h.status === 'HALAL') return ['Halal', 'حلال']
  if (!h.because.length) return ['Halal not confirmed', 'لم يُؤكَّد أنه حلال']
  if (h.because.length === 2) return ['Not halal · pork, alcohol', 'غير حلال · خنزير وكحول']
  return h.because[0] === 'pork' ? ['Not halal · pork', 'غير حلال · خنزير'] : ['Not halal · alcohol', 'غير حلال · كحول']
}
export const allergenNames: Record<string, Text> = {
  gluten: ['Gluten', 'غلوتين'], dairy: ['Milk', 'حليب'], nuts: ['Nuts', 'مكسرات'], sesame: ['Sesame', 'سمسم'], egg: ['Egg', 'بيض'], fish: ['Fish', 'سمك'], mustard: ['Mustard', 'خردل'],
  soy: ['Soy', 'صويا'], shellfish: ['Shellfish', 'قشريات'], celery: ['Celery', 'كرفس'], peanut: ['Peanut', 'فول سوداني'], peanuts: ['Peanut', 'فول سوداني'], sulphites: ['Sulphites', 'كبريتيت'],
}
