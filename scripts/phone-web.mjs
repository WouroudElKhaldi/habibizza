// Builds the phone app as a web page and puts it where the dashboard serves it: http://localhost:3000/app
// One address for every window means one shared fake restaurant. With --watch it builds again after each change.
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..'), mobile = join(root, 'apps/mobile'), target = join(root, 'apps/dashboard/public/app')
const say = (text) => console.log(`[phone at /app] ${text}`)

/**
 * New files go over the old ones, the start page last, so the address answers all the time, also while the server reads a file or two builds meet.
 * A window that is already open still asks for the pages of its own version: old files stay for two hours. Their names carry a code, so old and new can stand together.
 */
function put(out) {
  const page = join(out, 'index.html'), old = Date.now() - 2 * 3_600_000
  cpSync(out, target, { recursive: true, filter: (from) => from !== page })
  // Coming from the web home page, the browser fades from one page to the other.
  writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', '<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style></head>'))
  cpSync(page, join(target, 'index.html'))
  for (const name of readdirSync(target, { recursive: true })) {
    const file = join(target, name)
    try { if (!existsSync(join(out, name)) && statSync(file).isFile() && statSync(file).mtimeMs < old) rmSync(file) } catch { /* in use: the next build removes it */ }
  }
}

function build() {
  return new Promise((done) => {
    const started = Date.now(), out = mkdtempSync(join(root, 'apps/dashboard/.phone-')), log = []
    const p = spawn(process.execPath, [join(root, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', out], { cwd: mobile, env: { ...process.env, HBZ_WEB_BASE: '/app', CI: '1' } })
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => log.push(String(d)))
    p.on('close', (code) => {
      const ok = code === 0 && existsSync(join(out, 'index.html'))
      // The old copy stays until the new one is complete, so a mistake in the code never empties the page.
      if (ok) put(out)
      rmSync(out, { recursive: true, force: true })
      say(ok ? `ready after ${Math.round((Date.now() - started) / 1000)} s. Reload the window to see it.` : `not built, the last good copy stays.\n${log.join('').slice(-3000)}`)
      done(ok)
    })
  })
}

say('building, this takes a moment...')
const first = await build()
if (!process.argv.includes('--watch')) process.exit(first ? 0 : 1)

let timer, busy = false, again = false
const run = async () => { if (busy) { again = true; return } busy = true; do { again = false; say('something changed, building again...'); await build() } while (again); busy = false }
for (const dir of ['apps/mobile/app', 'apps/mobile/src', 'packages']) watch(join(root, dir), { recursive: true }, (_, file) => { if (file && !/node_modules|\.tsbuildinfo|\.test\./.test(file)) { clearTimeout(timer); timer = setTimeout(run, 1500) } })
say('watching for changes.')
