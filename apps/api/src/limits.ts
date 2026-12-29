import { createHash, createHmac } from 'node:crypto'
import { SetMetadata, type ExecutionContext } from '@nestjs/common'
import type { Database } from './database.ts'
import { DomainError } from './errors.ts'

const STRICT = 'hbz:strict'
/** For routes that the endpoint list marks as strict: signing in, codes, ordering. Tries per minute for one person, or one address when nobody is signed in. */
export const Strict = (perMinute = 20) => SetMetadata(STRICT, perMinute)
export const strictOf = (c: ExecutionContext) => Reflect.getMetadata(STRICT, c.getHandler()) as number | undefined

export class Limits {
  private readonly db: Database
  private readonly key: Buffer
  // An address can be guessed from a plain hash. The database address holds a password and is the same in every process.
  constructor(db: Database) { this.db = db; this.key = createHash('sha256').update(`limits ${db.url}`).digest() }
  /** Counts one try and refuses when there were too many. Counts also when the request itself is taken back. */
  async hit(name: string, who: string, max: number, seconds: number) {
    const now = Date.now(), size = seconds * 1_000, begin = now - (now % size), end = new Date(begin + size), key = `${name}:${createHmac('sha256', this.key).update(who).digest('hex')}`
    const [row] = await this.db.apart.$queryRaw<{ hits: number }[]>`
      INSERT INTO rate_limits (key, window_start, hits, expires_at) VALUES (${key}, ${new Date(begin)}, 1, ${end})
      ON CONFLICT (key, window_start) DO UPDATE SET hits = rate_limits.hits + 1 RETURNING hits`
    if ((row?.hits ?? 0) > max) throw new DomainError('RATE_LIMITED', { retryAfter: Math.max(1, Math.ceil((end.getTime() - now) / 1_000)) })
  }
}
