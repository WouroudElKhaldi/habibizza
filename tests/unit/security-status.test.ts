import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../../docs/${path}`, import.meta.url), 'utf8')
const ids = (text: string) => [...text.matchAll(/^\| ((?:SR|T)-\d+) \|/gm)].map((m) => m[1])
const status = read('security-status.md')

it('every requirement and every threat has one line that says how it stands', () => {
  const wanted = [...ids(read('05-security/security-requirements.md')), ...ids(read('05-security/threat-model.md'))]
  expect(wanted.length).toBeGreaterThan(45)
  expect(ids(status).toSorted()).toEqual(wanted.toSorted())
})
it('every proof is a file that exists', () => {
  const files = [...status.matchAll(/`([\w.-]+(?:\/[\w.-]+)+)`/g)].map((m) => m[1] ?? '')
  expect(files.length).toBeGreaterThan(40)
  expect(files.filter((f) => !existsSync(new URL(`../../${f}`, import.meta.url)))).toEqual([])
})
