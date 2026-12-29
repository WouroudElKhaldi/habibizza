import { unreadable, type Unreadable } from '../../../../../packages/tokens/src/index.ts'

const colors = ['brand', 'tomato', 'ember', 'bg', 'surface']
/** The first value that does not belong in a look, or nothing. */
export const strangeToken = (tokens: Record<string, string>) => Object.entries(tokens).find(([k, v]) => !(colors.includes(k) ? /^#[0-9a-f]{6}$/i.test(v) : k === 'corners' && ['round', 'soft'].includes(v)))?.[0]
/** Words that nobody could read with these colours, on a light or a dark screen. The Looks page uses the same rule. */
export function firstUnreadable(tokens: Record<string, string>): Unreadable | undefined {
  const { corners: _, ...look } = tokens
  return unreadable(look)[0]
}
