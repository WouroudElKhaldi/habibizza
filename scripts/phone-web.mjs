// Builds the phone app as a web page and puts it where the dashboard serves it: http://localhost:3000/app
// One address for every window means one shared fake restaurant. With --watch it builds again after each change.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { put } from './put.ts'

const root = join(import.meta.dirname, '..'), mobile = join(root, 'apps/mobile'), target = join(root, 'apps/dashboard/public/app')
const say = (text) => console.log(`[phone at /app] ${text}`)

/** Coming from the web home page, the browser fades from one page to the other. */
function fade(page) {
  writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', '<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style></head>'))
}

function build() {
  return new Promise((done) => {
    const started = Date.now(), out = mkdtempSync(join(root, 'apps/dashboard/.phone-')), log = []
    const p = spawn(process.execPath, [join(root, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', out], { cwd: mobile, env: { ...process.env, HBZ_WEB_BASE: '/app', CI: '1' } })
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => log.push(String(d)))
    p.on('close', (code) => {
      let ok = code === 0 && existsSync(join(out, 'index.html'))
      // The old copy stays until the new one is complete, so a mistake in the code never empties the page.
      if (ok) try { fade(join(out, 'index.html')); put(out, target) } catch (e) { ok = false; log.push(String(e)) }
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
