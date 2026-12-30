import { closeSync, ftruncateSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'

const HOUR = 3_600_000
/** The name carries the code of the content, so the same name means the same content. */
const coded = (name: string) => /[.-][0-9a-f]{32}\.\w+$/.test(name)
const look = (file: string) => statSync(file, { throwIfNoEntry: false })

/** Writes over the old content. Copying would lock or empty the file first, and renaming is refused on Windows while somebody reads. */
function write(file: string, content: Buffer) {
  mkdirSync(dirname(file), { recursive: true })
  const open = openSync(file, look(file) ? 'r+' : 'w')
  try {
    for (let done = 0; done < content.length;) done += writeSync(open, content, done, content.length - done, done)
    ftruncateSync(open, content.length)
  } finally { closeSync(open) }
}

/**
 * Puts a finished build where the server reads it, also while the server reads. A file that is there already is left alone:
 * the server answered 400 for a picture that was just being copied over itself. The start page comes last.
 * A window that is already open still asks for the pages of its own version: old files stay for two hours after the last build that had them.
 */
export function put(out: string, target: string, now = Date.now()) {
  const files = readdirSync(out, { recursive: true }).map(String).filter((name) => look(join(out, name))?.isFile()), time = new Date(now)
  for (const name of files.sort((a, b) => Number(a === 'index.html') - Number(b === 'index.html'))) {
    const from = join(out, name), to = join(target, name), same = look(to)?.size === look(from)?.size
    if (!same || !(coded(name) || readFileSync(from).equals(readFileSync(to)))) write(to, readFileSync(from))
    utimesSync(to, time, time)
  }
  const keep = new Set(files)
  for (const name of readdirSync(target, { recursive: true }).map(String)) {
    const file = join(target, name)
    try { const is = look(file); if (!keep.has(name) && is?.isFile() && is.mtimeMs < now - 2 * HOUR) rmSync(file) } catch { /* in use: the next build removes it */ }
  }
}
