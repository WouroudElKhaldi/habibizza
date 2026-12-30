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
  /** Takes one try back, because it was right. */
  async back(name: string, who: string, seconds: number) {
    const size = seconds * 1_000, now = Date.now()
    await this.db.apart.$executeRaw`UPDATE rate_limits SET hits = hits - 1 WHERE key = ${this.name(name, who)} AND window_start = ${new Date(now - (now % size))} AND hits > 0`
  }
  private name(name: string, who: string) { return `${name}:${createHmac('sha256', this.key).update(who).digest('hex')}` }
  /**
   * Counts a try before the password is looked at, so that many tries at once cannot slip through. Call `right` when it was right.
   * After 5 wrong ones: wait 1 minute, then 2, 4 … up to an hour. Forgotten a day after the last try.
   */
  async tries(name: string, who: string) {
    const key = this.name(`wrong-${name}`, who), start = new Date(0)
    const [row] = await this.db.apart.$queryRaw<{ hits: number }[]>`
      INSERT INTO rate_limits (key, window_start, hits, expires_at) VALUES (${key}, ${start}, 1, now() + interval '1 day')
      ON CONFLICT (key, window_start) DO UPDATE SET hits = CASE WHEN rate_limits.expires_at < now() THEN 1 ELSE rate_limits.hits + 1 END, expires_at = now() + interval '1 day'
      WHERE rate_limits.hits < 5 OR now() >= rate_limits.expires_at - interval '1 day' + make_interval(secs => least(60 * power(2, least(rate_limits.hits, 30) - 5), 3600))
      RETURNING hits`
    if (row) return
    const [wait] = await this.db.apart.$queryRaw<{ s: number }[]>`
      SELECT extract(epoch FROM expires_at - interval '1 day' + make_interval(secs => least(60 * power(2, least(hits, 30) - 5), 3600)) - now())::float8 AS s FROM rate_limits WHERE key = ${key} AND window_start = ${start}`
    throw new DomainError('ACCOUNT_LOCKED', { retryAfter: Math.max(1, Math.ceil(wait?.s ?? 1)) })
  }
  async right(name: string, who: string) { await this.db.apart.$executeRaw`DELETE FROM rate_limits WHERE key = ${this.name(`wrong-${name}`, who)}` }
  /** True only for the first who asks. For codes that work once. */
  async first(name: string, who: string, seconds: number) {
    return (await this.db.apart.$executeRaw`INSERT INTO rate_limits (key, window_start, hits, expires_at) VALUES (${this.name(name, who)}, ${new Date(0)}, 1, now() + make_interval(secs => ${seconds}::float8)) ON CONFLICT DO NOTHING`) === 1
  }
}
