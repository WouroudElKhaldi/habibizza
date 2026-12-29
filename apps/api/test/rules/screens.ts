import { emptyWorld } from '../../../../packages/fixtures/src/seed.ts'
import type { Product } from '../../../../packages/fixtures/src/menu.ts'

/** The pretend restaurant of the screens with its whole menu and nothing sold yet. */
export const screens = emptyWorld
export function need<T>(x: T | undefined): T { if (x === undefined) throw new Error('The example menu has changed'); return x }
export const pizzas: Product[] = emptyWorld().products.filter((p) => p.base.crust && p.variants.length > 1)
