import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { put } from '../../scripts/put.ts'

const code = (c: string) => c.repeat(32), HOUR = 3_600_000, now = Date.UTC(2026, 0, 2, 12)
const picture = `art/basil.${code('a')}.webp`, script = `index-${code('b')}.js`
let root: string, out: string, target: string
const write = (dir: string, name: string, text: string, time = now) => { writeFileSync(join(dir, name), text); utimesSync(join(dir, name), new Date(time), new Date(time)) }
const age = (name: string) => now - statSync(join(target, name)).mtimeMs

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'put-')); out = join(root, 'out'); target = join(root, 'target')
  mkdirSync(join(out, 'art'), { recursive: true }); mkdirSync(join(target, 'art'), { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

test('a first build arrives complete, and nothing else', () => {
  rmSync(target, { recursive: true })
  write(out, 'index.html', 'page'); write(out, picture, 'basil'); write(out, script, 'code')
  put(out, target, now)
  expect(readdirSync(target, { recursive: true }).map((x) => String(x).replaceAll('\\', '/')).sort()).toEqual(['art', picture, 'index.html', script].sort())
  expect(readFileSync(join(target, picture), 'utf8')).toBe('basil')
})

test('a file that is there already is not written again, only its time is new', () => {
  // Other letters of the same length show whether the file was written.
  write(target, picture, 'BASIL', now - 5 * HOUR); write(out, picture, 'basil')
  put(out, target, now)
  expect(readFileSync(join(target, picture), 'utf8')).toBe('BASIL')
  expect(age(picture)).toBe(0)
})

test('a broken copy is repaired, and a page without a code in its name always changes', () => {
  write(target, picture, 'bas'); write(out, picture, 'basil')
  write(target, 'index.html', 'old and longer'); write(out, 'index.html', 'new!')
  put(out, target, now)
  expect(readFileSync(join(target, picture), 'utf8')).toBe('basil')
  expect(readFileSync(join(target, 'index.html'), 'utf8')).toBe('new!')
})

test('files of an older version stay for two hours after the last build that had them', () => {
  write(target, script, 'code', now - 9 * HOUR); write(out, script, 'code', now - 9 * HOUR); write(out, 'index.html', 'one')
  put(out, target, now)
  rmSync(join(out, script)); write(out, 'index.html', 'two')
  put(out, target, now + HOUR)
  expect(existsSync(join(target, script))).toBe(true)
  put(out, target, now + 3 * HOUR)
  expect(existsSync(join(target, script))).toBe(false)
  expect(existsSync(join(target, 'index.html'))).toBe(true)
})
