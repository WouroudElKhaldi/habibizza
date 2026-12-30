import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { expect, it } from 'vitest'
import { operation, operations } from '../../apps/api/src/contract.ts'

// T-11. A field that the contract does not know, like `role` or `totalMinor`, must be refused and never quietly stored or ignored.
type Schema = { $ref?: string; properties?: Record<string, Schema>; items?: Schema; allOf?: Schema[]; anyOf?: Schema[]; oneOf?: Schema[]; additionalProperties?: boolean | Schema; unevaluatedProperties?: boolean }
type Raw = { requestBody?: { content: Record<string, { schema: Schema }> } }
const doc = parse(readFileSync(new URL('../../docs/06-api-specification/openapi.yaml', import.meta.url), 'utf8')) as { paths: Record<string, Record<string, Raw>>; components: { schemas: Record<string, Schema> } }
/** The message of the payment company has its shape; it is read as text and only its signature counts. */
const theirs = ['POST /payments/webhook/{provider}']
const bodies = operations().flatMap((name): [string, Schema][] => { const [method = '', path = ''] = name.split(' '), schema = doc.paths[path]?.[method.toLowerCase()]?.requestBody?.content['application/json']?.schema; return schema && !theirs.includes(name) ? [[name, schema]] : [] })

it('every request refuses a field that it does not know', () => {
  expect(bodies.length).toBeGreaterThan(80)
  expect(bodies.flatMap(([name]) => (operation(name).wrongIn('body', { zorg: 1 }).some((w) => w.field === 'zorg' && /^(additional|unevaluated)Properties$/.test(w.rule)) ? [] : [name]))).toEqual([])
})
it('and so does everything inside it', () => {
  const loose: string[] = []
  const look = (s: Schema | undefined, where: string, closed: boolean, seen: readonly string[]) => {
    if (!s) return
    if (s.$ref) { const name = s.$ref.split('/').pop() ?? ''; if (!seen.includes(name)) look(doc.components.schemas[name], where, closed, [...seen, name]); return }
    // A list of names with one kind of value is closed by that kind.
    const shut = closed || s.additionalProperties !== undefined && s.additionalProperties !== true || s.unevaluatedProperties === false
    if (s.properties && !shut) loose.push(where)
    for (const [k, x] of Object.entries(s.properties ?? {})) look(x, `${where}.${k}`, false, seen)
    look(s.items, `${where}[]`, false, seen)
    for (const x of [...(s.allOf ?? []), ...(s.anyOf ?? []), ...(s.oneOf ?? [])]) look(x, where, shut, seen)
  }
  for (const [name, schema] of bodies) look(schema, name, false, [])
  expect(loose).toEqual([])
})
