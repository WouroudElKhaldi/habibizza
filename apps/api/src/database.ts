import { AsyncLocalStorage } from 'node:async_hooks'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import { Prisma, PrismaClient } from './generated/prisma/client.ts'
import type { Log } from './http.ts'

export type Tx = Prisma.TransactionClient
/** Two changes that met: one of them was taken back completely and may simply run again. */
const met = (e: unknown) => {
  const text = e instanceof Error ? `${'code' in e ? String(e.code) : ''} ${JSON.stringify('meta' in e ? e.meta : '')} ${e.message}` : ''
  return /\bP2034\b|\b40001\b|\b40P01\b|deadlock detected|could not serialize/.test(text)
}

/** Prisma writes and reads times in UTC without saying so. In a session with another time zone they would be hours away from the `now()` of the database. */
const inUtc = { options: '-c TimeZone=UTC' }

export class Database {
  readonly url: string
  /** Always outside the running transaction. Only for what must stay when the change is taken back, like a counted try. */
  readonly apart: PrismaClient
  private readonly open = new AsyncLocalStorage<Tx>()
  constructor(url: string) {
    this.url = url
    this.apart = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 10, connectionTimeoutMillis: 5_000, ...inUtc }) })
  }
  /** The running transaction, or single statements when there is none. */
  get q(): Tx { return this.open.getStore() ?? this.apart }
  get inTransaction() { return this.open.getStore() !== undefined }
  /**
   * All or nothing. A transaction inside another joins it, so modules can call each other.
   * It may run again when two changes meet: do nothing in it that cannot be taken back, like calling another company. Use `emit` for that.
   */
  async transaction<T>(work: (tx: Tx) => Promise<T>, { seconds = 10 } = {}): Promise<T> {
    const outer = this.open.getStore()
    if (outer) return work(outer)
    for (let tries = 1; ; tries++) {
      try { return await this.apart.$transaction((tx) => this.open.run(tx, () => work(tx)), { maxWait: 5_000, timeout: seconds * 1_000 }) } catch (e) {
        if (tries >= 3 || !met(e)) throw e
        await new Promise((done) => setTimeout(done, 20 * tries + Math.random() * 30))
      }
    }
  }
  async answers() { await this.apart.$queryRaw`SELECT 1` }
  close() { return this.apart.$disconnect() }
}

/** Hears what other processes say through PostgreSQL, and connects again when the line breaks. */
export class Ear {
  private client: pg.Client | undefined
  private stopped = false
  private again: NodeJS.Timeout | undefined
  private readonly url: string
  private readonly channel: string
  private readonly on: { word: (text: string) => void; back?: () => void; log: Log }
  constructor(url: string, channel: 'hbz_jobs' | 'hbz_events', on: Ear['on']) { this.url = url; this.channel = channel; this.on = on }
  async start(first = true): Promise<void> {
    if (this.stopped) return
    const c = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 5_000, keepAlive: true })
    let lost = false
    const retry = () => { if (lost) return; lost = true; c.end().catch(() => undefined); if (!this.stopped) this.again = setTimeout(() => void this.start(false), 1_000).unref() }
    c.on('error', retry).on('end', retry).on('notification', (n) => this.on.word(n.payload ?? ''))
    this.client = c
    try { await c.connect(); await c.query(`LISTEN ${this.channel}`); if (!first) this.on.back?.() } catch { if (first) this.on.log({ level: 'error', event: 'database-away' }); retry() }
  }
  async stop() { this.stopped = true; clearTimeout(this.again); await this.client?.end().catch(() => undefined) }
}
