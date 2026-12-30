// A real PostgreSQL 18 without Docker and without installing anything: the program comes with the npm package.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import { Client } from 'pg'

export const api = path.resolve(import.meta.dirname, '..')
export const DATABASE = 'habibizza'
export type User = 'app' | 'migrate' | 'report'
export type Passwords = Record<User, string>
/** Only for a database on this computer, which nobody else can reach. */
export const localPasswords: Passwords = { app: 'local_only', migrate: 'local_only', report: 'local_only' }
export const localUrl = (user: User | 'postgres', port: number, database = DATABASE) => `postgresql://${user}:local_only@127.0.0.1:${port}/${database}`

/**
 * On Windows the package ends PostgreSQL by force, and 18 can start one more helper in that moment. It keeps the port and the files,
 * and the database would not start again. So: whoever still belongs to a dead owner of this port is ended.
 */
export function endLeftovers(port: number) {
  if (process.platform !== 'win32') return
  const script = `$ErrorActionPreference='SilentlyContinue'
    foreach ($id in (Get-NetTCPConnection -State Listen -LocalPort ${port}).OwningProcess | Select-Object -Unique) {
      if (-not (Get-Process -Id $id)) { Get-CimInstance Win32_Process -Filter "Name='postgres.exe' AND ParentProcessId=$id" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force } }
    }; exit 0`
  execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore' })
}

/** `throwaway` is for tests: faster, because nothing has to survive a power cut. */
export async function startServer(folder: string, port: number, throwaway = false) {
  const server = new EmbeddedPostgres({
    databaseDir: folder, port, persistent: true, user: 'postgres', password: 'local_only',
    // The same sorting and Arabic text on every computer, whatever language Windows speaks.
    initdbFlags: ['--encoding=UTF8', '--locale-provider=builtin', '--builtin-locale=C.UTF-8', '--locale=C', ...(throwaway ? ['--no-sync'] : [])],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'timezone=UTC', ...(throwaway ? ['-c', 'fsync=off', '-c', 'full_page_writes=off', '-c', 'synchronous_commit=off'] : [])],
    onLog: () => {}, onError: (e) => { if (/FATAL|PANIC/.test(String(e))) console.error(String(e)) },
  })
  const isNew = !existsSync(path.join(folder, 'PG_VERSION'))
  if (isNew) await server.initialise()
  endLeftovers(port)
  await server.start()
  return { server, isNew, stop: async () => { await server.stop(); endLeftovers(port) } }
}

/** Makes the three users and the database. Needs an administrator address; safe to run again. */
export async function setUpUsers(adminUrl: string, database: string, passwords: Passwords, copyOf = 'template1') {
  if (process.env.NODE_ENV === 'production' && Object.values(passwords).some((p) => p.length < 24)) throw new Error('Not done: production needs a password of at least 24 characters for every database user')
  const admin = new Client({ connectionString: adminUrl })
  await admin.connect()
  try {
    for (const user of ['migrate', 'app', 'report'] as const) {
      const { rowCount } = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [user])
      await admin.query(`${rowCount ? 'ALTER' : 'CREATE'} ROLE ${user} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${admin.escapeLiteral(passwords[user])}`)
    }
    const name = admin.escapeIdentifier(database)
    if (!(await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])).rowCount) await admin.query(`CREATE DATABASE ${name} OWNER migrate TEMPLATE ${admin.escapeIdentifier(copyOf)}`)
    await admin.query(`REVOKE ALL ON DATABASE ${name} FROM PUBLIC`)
    await admin.query(`GRANT CONNECT ON DATABASE ${name} TO app, report`)
  } finally { await admin.end() }
}

/** Every migration that is still missing, then the rights of each user. */
export async function migrate(migrateUrl: string) {
  prisma(['migrate', 'deploy'], migrateUrl)
  const db = new Client({ connectionString: migrateUrl })
  await db.connect()
  try { await db.query(readFileSync(path.join(api, 'prisma/grants.sql'), 'utf8')) } finally { await db.end() }
}

export function prisma(args: string[], url: string) {
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js')
  return execFileSync(process.execPath, [cli, ...args], { cwd: api, env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}
