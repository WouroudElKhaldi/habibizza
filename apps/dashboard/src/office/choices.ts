import type { Schemas } from '@hbz/contracts'

export type Option = Schemas['OptionGroup']['options'][number]
/** What the server needs to keep every choice as it is. A choice that is left out is deleted, so all of them go along. */
export const optionInputs = (options: Option[]): (Schemas['OptionInput'] & { id: string })[] => options.map((o) => ({ id: o.id, name: o.name, ...(o.nameAr ? { nameAr: o.nameAr } : {}), priceDeltaMinor: o.priceDeltaMinor }))
/** One place up. */
export function moved(options: Option[], id: string): Option[] {
  const i = options.findIndex((o) => o.id === id), one = options[i], before = options[i - 1]
  return one && before ? options.map((o, k) => (k === i - 1 ? one : k === i ? before : o)) : options
}
/** Does this kind of ingredient belong among these choices? A sauce is no crust, but the finishing touches may be anything else. */
export const fits = (group: string, kind: string) => { const own = ['crust', 'sauce', 'cheese'].find((k) => group === k); return own ? kind === own : kind !== 'crust' }
