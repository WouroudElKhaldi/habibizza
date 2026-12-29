import type { ColorToken } from '@hbz/tokens'
import type { Kind } from './menu'

/** A simple coloured drawing on a 48 grid, for sides and drinks that have no painted picture yet. */
export type Sketch = readonly (readonly [path: string, fill: ColorToken])[]
const glass = (drink: ColorToken): Sketch => [['M29 3 37 1l1 2.500-6.500 1.700L27 40h-3Z', 'tomato'], ['M12 9h24l-3.500 34a3 3 0 0 1-3 2.500h-11a3 3 0 0 1-3-2.500Z', 'paper'], ['M13.800 16h20.400l-2.700 25.500a2 2 0 0 1-2 1.800h-11a2 2 0 0 1-2-1.800Z', drink], ['M17 21h6v6h-6ZM24.500 25.500h6v6h-6Z', 'paper']]
const bowl = (what: ColorToken, dots: ColorToken): Sketch => [['M10 25 13 14l8-3 7 2 8 1 3 11ZM17 13l5-5 7 2 3 6Z', what], ['M15 19a1.500 1.500 0 1 0 .010 0ZM23 13a1.500 1.500 0 1 0 .010 0ZM30 18a1.500 1.500 0 1 0 .010 0ZM22 20a1.500 1.500 0 1 0 .010 0ZM34 21a1.500 1.500 0 1 0 .010 0Z', dots], ['M5 24h38c0 11-7 18-14 18H19C12 42 5 35 5 24Z', 'brandTrack']]
const own: Record<string, Sketch> = {
  'french-fries': [['M11 25 9 9l4-.500 3 16ZM17 25V5h4.500v20ZM22.500 25 24 7l4.500.400L27 25ZM28 25l3-18 4.300.800L32 25ZM33 25l3.500-14 4 1L37 25Z', 'gold'], ['M8 21c10 5 22 5 32 0l-4 23H12Z', 'tomato'], ['M19 32a5 5 0 1 0 10 0 5 5 0 0 0-10 0Z', 'paper']],
  'batata-harra': bowl('gold', 'tomato'), cola: glass('kraftDark'), 'orange-juice': glass('ember'), water: glass('infoSoft'),
}
export const sketchOf = (p: { slug: string; kind: Kind }): Sketch => own[p.slug] ?? (p.kind === 'DRINK' ? glass('sage') : bowl('kraft', 'sage'))
