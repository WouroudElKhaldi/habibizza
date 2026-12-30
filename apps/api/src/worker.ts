// Only the jobs, without the API: node src/worker.ts. The API then runs with JOBS=apart.
import { Database } from './database.ts'
import { print } from './http.ts'
import { Limits } from './limits.ts'
import { makeHandlers } from './jobs.ts'
import { senderFor } from './mail.ts'
import { KeyRing } from './modules/auth/secrets.ts'
import { dropOld } from './modules/cart/baskets.ts'
import { lateOrders } from './modules/orders/end.ts'
import { Books } from './modules/payments/books.ts'
import { PayAt, Payments } from './modules/payments/payments.ts'
import { providerFor } from './modules/payments/provider.ts'
import { Promotions } from './modules/promotions/promotions.ts'
import { Worker } from './outbox.ts'
import { Rounds } from './rounds.ts'
import { readSettings } from './settings.ts'

try {
  const settings = readSettings(process.env), db = new Database(settings.databaseUrl), worker = new Worker(db, makeHandlers(settings.keys, senderFor(settings.production)), print)
  const books = new Books(db, print), ring = new KeyRing(settings.keys), promotions = new Promotions(db, ring), payments = new Payments(books, new Limits(db), ring, new PayAt(providerFor(settings.production, settings.publicUrl), settings.publicUrl)), rounds = [new Rounds(() => payments.round(), print), new Rounds(() => lateOrders({ books, promotions }), print), new Rounds(() => dropOld(db), print, 3_600_000)]
  await worker.start()
  rounds.forEach((r) => r.start())
  const stop = async () => { await Promise.all([worker.stop(), ...rounds.map((r) => r.stop())]); await db.close(); process.exit(0) }
  process.once('SIGINT', stop).once('SIGTERM', stop)
  console.log('Worker: waiting for jobs')
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
