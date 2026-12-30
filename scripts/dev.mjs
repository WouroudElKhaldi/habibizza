// pnpm dev: starts every part of Habibizza in one window. Ctrl + C stops all of them.
// The staff pages use the server and ask for a sign-in. Only the example, without a server: NEXT_PUBLIC_API_URL= pnpm dev
import { spawn } from 'node:child_process'
import { createConnection } from 'node:net'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..'), next = join(root, 'node_modules/next/dist/bin/next')
const server = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/v1'
// One after the other where one needs the one before: the database, its example, then everything that asks it.
const database = { name: 'data', port: Number(process.env.LOCAL_DB_PORT ?? 5433), dir: 'apps/api', args: ['prisma/local.ts'], ready: 'Database ready' }
const example = { name: 'data', dir: 'apps/api', args: ['prisma/local-staff.ts', 'quiet'], once: true }
const parts = [
  { name: 'staff', port: 3000, dir: 'apps/dashboard', args: [next, 'dev', '-p', '3000'], env: { NEXT_PUBLIC_API_URL: server } },
  { name: 'table', port: 3002, dir: 'apps/table', args: [next, 'dev', '-p', '3002'] },
  { name: 'api', port: 3001, dir: 'apps/api', args: ['--watch-path=src', 'src/main.ts'] },
  { name: 'phone', dir: '.', args: [join(root, 'scripts/phone-web.mjs'), '--watch'] },
]
const answers = (port, host) => new Promise((done) => {
  const s = createConnection({ port, host })
  s.once('connect', () => { s.destroy(); done(true) }).once('error', () => done(false))
})
const busy = async (port) => (await Promise.all([answers(port, '127.0.0.1'), answers(port, '::1')])).some(Boolean)

const running = new Set()
let stopping = false
/** Comes back when the part is ready: at once, after its `ready` line, or at its end when it runs only `once`. False: it did not work. */
async function start(p) {
  if (p.port && await busy(p.port)) { console.log(`[${p.name}] port ${p.port} is already in use, so this part is not started again.`); return true }
  const child = spawn(process.execPath, p.args, { cwd: join(root, p.dir), stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...p.env } })
  running.add(child)
  return new Promise((done) => {
    for (const out of [child.stdout, child.stderr]) {
      let rest = ''
      out.setEncoding('utf8').on('data', (d) => { const lines = (rest + d).split(/\r?\n/); rest = lines.pop() ?? ''; for (const l of lines) { if (l.trim()) console.log(`[${p.name}] ${l}`); if (p.ready && l.includes(p.ready)) done(true) } })
    }
    child.on('exit', (code) => { running.delete(child); if (!stopping && !(p.once && code === 0)) console.log(`[${p.name}] stopped (code ${code}). The other parts keep running.`); done(code === 0) })
    if (!p.ready && !p.once) done(true)
  })
}

const stop = () => {
  if (stopping) return
  stopping = true
  // On Windows a stopped parent leaves its helpers behind, so the whole tree of each part is ended.
  for (const c of running) if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' }); else c.kill('SIGTERM')
  setTimeout(() => process.exit(0), 1500)
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop)

if (server) { if (!(await start(database) && await start(example))) console.log('[data] The database is not ready. The staff pages will not be able to sign anybody in.') }
if (!stopping) {
  for (const p of parts) if (server || p.name !== 'api') await start(p)
  console.log(`\nOpen http://localhost:3000\n${server ? 'Staff: http://localhost:3000/dashboard   How to sign in: pnpm staff\n' : ''}The phone app at /app is ready about a minute after the first start.\nPress Ctrl + C to stop.\n`)
}
