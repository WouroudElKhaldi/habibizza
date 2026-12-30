// Only the jobs, without the API: node src/worker.ts. The API then runs with JOBS=apart.
import { Database } from './database.ts'
import { print } from './http.ts'
import { Limits } from './limits.ts'
import { makeHandlers } from './jobs.ts'
import { senderFor } from './mail.ts'
import { KeyRing } from './modules/auth/secrets.ts'
import { Books } from './modules/payments/books.ts'
import { PayAt, Payments } from './modules/payments/payments.ts'
import { providerFor } from './modules/payments/provider.ts'
import { Worker } from './outbox.ts'
import { Rounds } from './rounds.ts'
import { readSettings } from './settings.ts'

try {
  const settings = readSettings(process.env), db = new Database(settings.databaseUrl), worker = new Worker(db, makeHandlers(settings.keys, senderFor(settings.production)), print)
  const payments = new Payments(new Books(db, print), new Limits(db), new KeyRing(settings.keys), new PayAt(providerFor(settings.production, settings.publicUrl), settings.publicUrl)), rounds = new Rounds(() => payments.round(), print)
  await worker.start()
  rounds.start()
  const stop = async () => { await Promise.all([worker.stop(), rounds.stop()]); await db.close(); process.exit(0) }
  process.once('SIGINT', stop).once('SIGTERM', stop)
  console.log('Worker: waiting for jobs')
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
