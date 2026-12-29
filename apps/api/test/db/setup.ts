// One real PostgreSQL for all database tests, in a temporary folder and on a free port. It is removed afterwards.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { TestProject } from 'vitest/node'
import { localPasswords, localUrl, migrate, setUpUsers, startServer } from '../../prisma/server.ts'

declare module 'vitest' { export interface ProvidedContext { port: number } }

const freePort = () => new Promise<number>((done, fail) => {
  const s = createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)) })
})

export default async function setup(project: TestProject) {
  const folder = mkdtempSync(path.join(tmpdir(), 'hbz-db-')), port = await freePort()
  const { server } = await startServer(path.join(folder, 'data'), port, true)
  const stop = async () => { await server.stop(); rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) }
  try {
    // Migrated once; every test file works in a copy.
    await setUpUsers(localUrl('postgres', port, 'postgres'), 'migrated', localPasswords)
    await migrate(localUrl('migrate', port, 'migrated'))
    for (const name of ['rules', 'seed_base', 'seed_kept', 'seed_demo', 'drift']) await setUpUsers(localUrl('postgres', port, 'postgres'), name, localPasswords, 'migrated')
  } catch (e) { await stop(); throw e }
  project.provide('port', port)
  return stop
}
