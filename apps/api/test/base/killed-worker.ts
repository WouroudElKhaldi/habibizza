// A worker that never finishes its job, for the test that kills it.
import { Database } from '../../src/database.ts'
import { Worker } from '../../src/outbox.ts'

const db = new Database(process.env.DATABASE_URL ?? '')
await new Worker(db, {
  slow: async (_, tx) => {
    await tx.$executeRaw`INSERT INTO settings (key, value, updated_at) VALUES ('slow', '100', now())`
    console.log('in the middle')
    await new Promise((done) => setTimeout(done, 25_000))
  },
}, () => {}).step()
