import type { ArtName } from './art-names'

/** Everything on the menu that is not a pizza, seen from above. Nothing for a dish that has no drawing yet. */
const dishes = ['fattoush', 'toum-dip', 'mint-lemonade', 'ayran'] as const
export const dishOf = (slug: string): ArtName | undefined => { const d = dishes.find((x) => x === slug); return d && `dish/${d}` }
