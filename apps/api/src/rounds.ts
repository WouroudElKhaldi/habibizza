import { nameOf, type Log } from './http.ts'

/** Does a piece of work every 2 seconds, and at once again while there is more. Several processes may do the same: the work itself makes sure that nothing is taken twice. */
export class Rounds {
  private readonly work: () => Promise<boolean>
  private readonly log: Log
  private wake: (() => void) | undefined
  private running: Promise<void> | undefined
  private stopping = false
  constructor(work: () => Promise<boolean>, log: Log) { this.work = work; this.log = log }
  start() { this.running = this.loop() }
  private async loop() {
    let away = false
    while (!this.stopping) {
      let more = false
      try { more = await this.work(); away = false } catch (e) { if (!away) this.log({ level: 'error', event: 'round-waits', ...nameOf(e) }); away = true }
      if (!more && !this.stopping) await new Promise<void>((done) => { const t = setTimeout(done, 2_000); this.wake = () => { clearTimeout(t); done() } })
    }
  }
  /** Finishes the round in hand first. */
  async stop() { this.stopping = true; this.wake?.(); await this.running }
}
