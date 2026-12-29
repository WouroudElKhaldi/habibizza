import type { World } from '@hbz/fixtures'
import type { Me } from '../state/app'
import type { At } from './code'

/** A real phone keeps its own example restaurant, so the table page could not know this table. This works once the server exists. */
export const openTable = (_token: string, _me: Pick<Me, 'lang' | 'theme' | 'bigText' | 'contact'>): boolean => false
export const mySeat = (_all: World): At | undefined => undefined
