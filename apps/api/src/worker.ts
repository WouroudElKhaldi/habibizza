// Only the jobs, without the API: node src/worker.ts. The API then runs with JOBS=apart.
import { Database } from './database.ts'
import { print } from './http.ts'
import { handlers } from './jobs.ts'
import { Worker } from './outbox.ts'
import { readSettings } from './settings.ts'

try {
  const db = new Database(readSettings(process.env).databaseUrl), worker = new Worker(db, handlers, print)
  await worker.start()
  const stop = async () => { await worker.stop(); await db.close(); process.exit(0) }
  process.once('SIGINT', stop).once('SIGTERM', stop)
  console.log('Worker: waiting for jobs')
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
