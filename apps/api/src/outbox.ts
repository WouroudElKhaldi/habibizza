import { Prisma } from './generated/prisma/client.ts'
import type { Database, Tx } from './database.ts'
import { Ear } from './database.ts'
import { nameOf, type Log } from './http.ts'
import { newId } from './ids.ts'

/** `live` names who hears it at once, like `order:<id>`. `data` says what changed, never the details: they are loaded with the reader's own rights. */
export type Event = { type: string; about?: string; data: Prisma.InputJsonObject; live?: string[] }
type Stored = { data: Prisma.JsonObject; live?: string[] }
export type Job = { id: string; type: string; about: string | null; data: Prisma.JsonObject }
/** Runs in the same transaction that ticks the job off. For the outside world use `job.id` as the number that makes a second try harmless. */
export type Handler = (job: Job, tx: Tx) => Promise<void>

/** Writes an event together with the change it belongs to. Both are saved or neither. */
export async function emit(db: Database, { type, about, data, live }: Event) {
  if (!db.inTransaction) throw new Error(`The event ${type} needs the transaction of its change`)
  const id = newId()
  await db.q.outboxEvent.create({ data: { id, type, aggregateId: about ?? null, payload: { data, ...(live ? { live } : {}) } } })
  await db.q.$executeRaw`SELECT pg_notify('hbz_jobs', '')`
  // PostgreSQL delivers this only when the transaction is saved.
  if (live) await db.q.$executeRaw`SELECT pg_notify('hbz_events', ${JSON.stringify({ id, type, data, live })})`
  return id
}

const TRIES = 10
/** 5 seconds, 10, 20 … at most an hour. */
export const pause = (tries: number) => Math.min(5 * 2 ** (tries - 1), 3_600)

/** Takes jobs one after the other. Any number of workers can run: a row that one of them holds is skipped by the others. */
export class Worker {
  private readonly db: Database
  private readonly handlers: Record<string, Handler>
  private readonly log: Log
  private readonly ear: Ear
  private wake: (() => void) | undefined
  private running: Promise<void> | undefined
  private stopping = false
  constructor(db: Database, handlers: Record<string, Handler>, log: Log) {
    this.db = db; this.handlers = handlers; this.log = log
    this.ear = new Ear(db.url, 'hbz_jobs', { word: () => this.wake?.(), log })
  }
  /** One job. When this process dies in the middle, PostgreSQL takes everything back and the next worker starts it again. */
  async step(): Promise<'done' | 'failed' | 'empty'> {
    let job: Job | undefined
    try {
      return await this.db.transaction(async (tx) => {
        job = undefined
        const [row] = await tx.$queryRaw<{ id: string; type: string; about: string | null; payload: Stored }[]>`
          SELECT id, type, aggregate_id AS about, payload FROM outbox_events WHERE published_at IS NULL AND failed_at IS NULL AND next_try_at <= now()
          ORDER BY next_try_at, created_at LIMIT 1 FOR UPDATE SKIP LOCKED`
        if (!row) return 'empty'
        job = { id: row.id, type: row.type, about: row.about, data: row.payload.data }
        await this.handlers[row.type]?.(job, tx)
        await tx.$executeRaw`UPDATE outbox_events SET published_at = now(), attempts = attempts + 1 WHERE id = ${row.id}::uuid`
        return 'done'
      }, { seconds: 30 })
    } catch (e) {
      if (!job) throw e
      await this.failed(job, e)
      return 'failed'
    }
  }
  private async failed(job: Job, e: unknown) {
    const { error = '' } = nameOf(e)
    const [row] = await this.db.apart.$queryRaw<{ attempts: number }[]>`UPDATE outbox_events SET attempts = attempts + 1, last_error = ${error.slice(0, 200)} WHERE id = ${job.id}::uuid AND published_at IS NULL AND failed_at IS NULL RETURNING attempts`
    if (!row) return
    const over = row.attempts >= TRIES
    await this.db.apart.$executeRaw`UPDATE outbox_events SET next_try_at = now() + make_interval(secs => ${pause(row.attempts)}::float8), failed_at = CASE WHEN ${over} THEN now() END WHERE id = ${job.id}::uuid AND published_at IS NULL AND failed_at IS NULL`
    // "job-gave-up" is what an alert looks for: the row stays and somebody has to look at it.
    this.log({ level: 'error', event: over ? 'job-gave-up' : 'job-failed', job: `${job.type} ${job.id}`, ...nameOf(e) })
  }
  async start() {
    await this.ear.start()
    this.running = this.loop()
  }
  private async loop() {
    let away = false, cleaned = 0
    while (!this.stopping) {
      let found = false
      try {
        if (Date.now() - cleaned > 3_600_000) { cleaned = Date.now(); await tidy(this.db) }
        found = (await this.step()) !== 'empty'
        away = false
      } catch (e) { if (!away) this.log({ level: 'error', event: 'worker-waits', ...nameOf(e) }); away = true }
      // The word of a new job can get lost, and a second try has no word: so it also looks by itself.
      if (!found && !this.stopping) await new Promise<void>((done) => { const t = setTimeout(done, 2_000); this.wake = () => { clearTimeout(t); done() } })
    }
  }
  /** Finishes the job in hand first. */
  async stop() { this.stopping = true; this.wake?.(); await this.running; await this.ear.stop() }
}

/** Removes what has done its work. Jobs that gave up stay. */
export async function tidy(db: Database) {
  await db.apart.$executeRaw`DELETE FROM rate_limits WHERE expires_at < now()`
  await db.apart.$executeRaw`DELETE FROM idempotency_keys WHERE expires_at < now()`
  await db.apart.$executeRaw`DELETE FROM verification_codes WHERE created_at < now() - interval '1 day'`
  await db.apart.$executeRaw`DELETE FROM sessions WHERE least(coalesce(revoked_at, expires_at), expires_at) < now() - interval '90 days'`
  await db.apart.$executeRaw`DELETE FROM outbox_events WHERE published_at < now() - interval '30 days'`
  await db.apart.$executeRaw`DELETE FROM notifications WHERE created_at < now() - interval '1 year'`
}
