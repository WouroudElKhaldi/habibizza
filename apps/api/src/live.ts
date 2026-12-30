import type { Database } from './database.ts'
import { Ear } from './database.ts'
import { DomainError } from './errors.ts'
import type { Log, Request, Response } from './http.ts'
import type { Prisma } from './generated/prisma/client.ts'
import { firstIdOf, timeOf } from './ids.ts'

type Word = { id: string; type: string; data: Prisma.JsonObject; live: string[] }
type Reader = { hear: (w: Word) => void; end: () => void }
export type Rhythm = { beat: number; check: number }

/** Live updates (Server-Sent Events): the kitchen screen and the order on the phone hear at once that something changed. */
export class Live {
  private readonly db: Database
  private readonly readers = new Map<string, Set<Reader>>()
  private readonly ear: Ear
  private readonly rhythm: Rhythm
  constructor(db: Database, log: Log, rhythm: Rhythm = { beat: 20_000, check: 60_000 }) {
    this.db = db; this.rhythm = rhythm
    // While the line was broken words were lost. Closing the streams makes every client come back and ask for what it missed.
    this.ear = new Ear(db.url, 'hbz_events', { word: (text) => this.pass(JSON.parse(text) as Word), back: () => this.endAll(), log })
  }
  start() { return this.ear.start() }
  async stop() { this.endAll(); await this.ear.stop() }
  private endAll() { for (const set of [...this.readers.values()]) for (const r of [...set]) r.end() }
  private pass(w: Word) { const all = new Set(w.live.flatMap((c) => [...(this.readers.get(c) ?? [])])); for (const r of all) r.hear(w) }

  /** `mayRead` is asked at the start and again every minute, so a person who lost the right stops hearing. */
  async stream(req: Request, res: Response, channel: string, mayRead: () => Promise<boolean>) {
    if (!(await mayRead())) throw new DomainError('NOT_FOUND')
    let waiting: Word[] | undefined = [], over = false
    const sent = new Set<string>(), timers: NodeJS.Timeout[] = [], set = this.readers.get(channel) ?? new Set<Reader>()
    const write = (w: Word) => { if (over || sent.has(w.id)) return; sent.add(w.id); if (sent.size > 500) sent.delete([...sent][0] ?? ''); res.write(`event: ${w.type}\nid: ${w.id}\ndata: ${JSON.stringify(w.data)}\n\n`) }
    const reader: Reader = { hear: (w) => { if (waiting) waiting.push(w); else write(w) }, end: () => { if (over) return; over = true; timers.forEach(clearInterval); set.delete(reader); if (!set.size) this.readers.delete(channel); res.end() } }
    res.once('close', reader.end)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('X-Accel-Buffering', 'no')
    // Without no-transform a web server in between (the dashboard's) packs the line and keeps every word until the packet is full.
    res.setHeader('Cache-Control', 'no-store, no-transform')
    res.status(200).write('retry: 3000\n\n')
    // First listen, then read what was missed: nothing can fall in between.
    this.readers.set(channel, set.add(reader))
    const last = req.headers['last-event-id']
    try { if (typeof last === 'string' && /^[0-9a-f-]{36}$/i.test(last)) for (const w of await this.missed(channel, last)) write(w) } catch (e) { reader.end(); throw e }
    waiting.forEach(write)
    waiting = undefined
    if (over) return
    timers.push(setInterval(() => res.write(': here\n\n'), this.rhythm.beat), setInterval(() => void mayRead().catch(() => false).then((ok) => { if (!ok) reader.end() }), this.rhythm.check))
  }
  /** Ids follow the time they were made, not the time they were saved, so it looks a little further back. Hearing something twice does no harm. */
  private async missed(channel: string, last: string): Promise<Word[]> {
    const since = new Date(Math.max(timeOf(last).getTime() - 10_000, Date.now() - 3_600_000))
    const rows = await this.db.apart.$queryRaw<{ id: string; type: string; payload: { data: Prisma.JsonObject; live: string[] } }[]>`
      SELECT id, type, payload FROM outbox_events WHERE id >= ${firstIdOf(since)}::uuid AND id <> ${last}::uuid AND payload->'live' @> to_jsonb(${channel}::text) ORDER BY id LIMIT 500`
    return rows.map(({ id, type, payload }) => ({ id, type, ...payload }))
  }
}
