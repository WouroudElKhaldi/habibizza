import { createHash } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'

/** Prisma writes times in UTC without saying so. The database must count in UTC too, or its now() is hours away from them. */
export const connect = (connectionString: string) => new PrismaClient({ adapter: new PrismaPg({ connectionString, options: '-c TimeZone=UTC' }) })
export type Db = ReturnType<typeof connect>

/** The same name always gives the same id, so a seed can run twice. Version 8 of UUID means: made by our own rule. */
export function seedId(name: string) {
  const h = createHash('sha256').update(`habibizza:${name}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}
export const secretHash = (text: string) => createHash('sha256').update(text).digest('hex')

export function refuseInProduction(what: string) {
  if (process.env.NODE_ENV === 'production') throw new Error(`Not done: the ${what} seed is pretend data and never runs in production`)
}
