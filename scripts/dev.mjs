// pnpm dev: starts every part of Habibizza in one window. Ctrl + C stops all of them.
import { spawn } from 'node:child_process'
import { createConnection } from 'node:net'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..'), next = join(root, 'node_modules/next/dist/bin/next')
const parts = [
  { name: 'staff', port: 3000, dir: 'apps/dashboard', args: [next, 'dev', '-p', '3000'] },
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
for (const p of parts) {
  if (p.port && await busy(p.port)) { console.log(`[${p.name}] port ${p.port} is already in use, so this part is not started again.`); continue }
  const child = spawn(process.execPath, p.args, { cwd: join(root, p.dir), stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
  running.add(child)
  for (const out of [child.stdout, child.stderr]) {
    let rest = ''
    out.setEncoding('utf8').on('data', (d) => { const lines = (rest + d).split(/\r?\n/); rest = lines.pop() ?? ''; for (const l of lines) if (l.trim()) console.log(`[${p.name}] ${l}`) })
  }
  child.on('exit', (code) => { running.delete(child); if (!stopping) console.log(`[${p.name}] stopped (code ${code}). The other parts keep running.`) })
}
console.log('\nOpen http://localhost:3000\nThe phone app at /app is ready about a minute after the first start.\nPress Ctrl + C to stop.\n')

const stop = () => {
  if (stopping) return
  stopping = true
  // On Windows a stopped parent leaves its helpers behind, so the whole tree of each part is ended.
  for (const c of running) if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' }); else c.kill('SIGTERM')
  setTimeout(() => process.exit(0), 1500)
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop)
