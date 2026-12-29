// pnpm --filter @hbz/api db : the database for local work, on 127.0.0.1 only. Stop it with Ctrl+C; the data stays.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { api, DATABASE, localPasswords, localUrl, migrate, setUpUsers, startServer } from './server.ts'

if (process.env.NODE_ENV === 'production') throw new Error('Not started: this database is only for local work')
const port = Number(process.env.LOCAL_DB_PORT ?? 5433)
const home = path.resolve(api, '../../infra/local')
mkdirSync(home, { recursive: true })
writeFileSync(path.join(home, '.gitignore'), '*\n')

const { server } = await startServer(path.join(home, 'postgres'), port)
await setUpUsers(localUrl('postgres', port, 'postgres'), DATABASE, localPasswords)
await migrate(localUrl('migrate', port))
console.log(`Database ready. DATABASE_URL=${localUrl('app', port)}`)

const stop = async () => { await server.stop(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
