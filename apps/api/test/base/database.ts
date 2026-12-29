import { Client } from 'pg'
import { inject } from 'vitest'
import { localUrl } from '../../prisma/server.ts'
import type { Database } from '../../src/database.ts'

/** An empty database of its own for one test file. Gives the address of the user `app`, the one the server uses. */
export async function freshDatabase(name: string) {
  const port = inject('port'), admin = new Client({ connectionString: localUrl('postgres', port, 'postgres') })
  await admin.connect()
  try {
    await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(name)} OWNER migrate TEMPLATE migrated`)
    await admin.query(`GRANT CONNECT ON DATABASE ${admin.escapeIdentifier(name)} TO app`)
  } finally { await admin.end() }
  return localUrl('app', port, name)
}

/** Any table will do to see whether work was saved, and how often. */
export const mark = (tx: Database['q'], key: string) => tx.$executeRaw`INSERT INTO settings (key, value, updated_at) VALUES (${key}, '1', now()) ON CONFLICT (key) DO UPDATE SET value = to_jsonb((settings.value#>>'{}')::int + 1)`
export const marksIn = (db: Database) => async (key: string) => Number((await db.apart.setting.findUnique({ where: { key } }))?.value ?? 0)
