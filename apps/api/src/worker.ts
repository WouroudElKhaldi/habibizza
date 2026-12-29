// Only the jobs, without the API: node src/worker.ts. The API then runs with JOBS=apart.
import { Database } from './database.ts'
import { print } from './http.ts'
import { makeHandlers } from './jobs.ts'
import { senderFor } from './mail.ts'
import { Worker } from './outbox.ts'
import { readSettings } from './settings.ts'

try {
  const settings = readSettings(process.env), db = new Database(settings.databaseUrl), worker = new Worker(db, makeHandlers(settings.keys, senderFor(settings.production)), print)
  await worker.start()
  const stop = async () => { await worker.stop(); await db.close(); process.exit(0) }
  process.once('SIGINT', stop).once('SIGTERM', stop)
  console.log('Worker: waiting for jobs')
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
