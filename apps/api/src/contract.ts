// The contract decides: addresses, answers, who may call and what a request may contain come from openapi.yaml and are not written a second time here.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import addFormats from 'ajv-formats'
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js'
import { parse } from 'yaml'

type Json = Record<string, unknown>
type Param = { $ref?: string; name: string; in: 'path' | 'query' | 'header'; required?: boolean; schema: Json }
type Raw = { security?: Json[]; parameters?: Param[]; requestBody?: { required?: boolean; content?: Json }; responses: Record<string, { content?: Json }>; 'x-permission'?: string }
export type Wrong = { field: string; rule: string }
export type Operation = {
  name: string; method: string; path: string; status: number; isPublic: boolean
  /** Ways to sign in that the operation accepts, like `customerToken`. */
  by: string[]; permission: string | undefined; needsKey: boolean; isStream: boolean
  /** Turns the text of an address into numbers and booleans, in place. */
  wrongIn: (part: 'path' | 'query' | 'body', value: unknown) => Wrong[]
  wrongAnswer: (value: unknown) => string[]
}

const file = path.resolve(import.meta.dirname, '../../../docs/06-api-specification/openapi.yaml')
const doc = parse(readFileSync(file, 'utf8')) as { paths: Record<string, Record<string, Raw>>; components: { parameters: Record<string, Param> } }
const strict = new Ajv2020({ strict: false, allErrors: true }), loose = new Ajv2020({ strict: false, allErrors: true, coerceTypes: true, useDefaults: true })
for (const ajv of [strict, loose]) { addFormats.default(ajv); ajv.addSchema(doc, 'api') }

/** A schema that stands inside the document looks up its references from outside. */
const outside = (schema: unknown) => JSON.parse(JSON.stringify(schema).replaceAll('"$ref":"#/', '"$ref":"api#/')) as Json
const jsonOf = (content: Json | undefined) => (content?.['application/json'] as { schema: Json } | undefined)?.schema
const wrongs = (list: ErrorObject[] | null | undefined): Wrong[] => (list ?? []).slice(0, 20).map((e) => {
  const extra: unknown = e.params['missingProperty'] ?? e.params['additionalProperty'] ?? e.params['unevaluatedProperty']
  return { field: [...e.instancePath.split('/').slice(1), ...(typeof extra === 'string' ? [extra.slice(0, 60)] : [])].join('.'), rule: e.keyword }
})

const known = new Map<string, Operation>()
/** `operation('POST /orders')`. A name that is not in the contract stops the start. */
export function operation(name: string): Operation {
  const old = known.get(name)
  if (old) return old
  const [method = '', address = ''] = name.split(' '), raw = doc.paths[address]?.[method.toLowerCase()]
  if (!raw) throw new Error(`Not in openapi.yaml: ${name}`)
  const params = (raw.parameters ?? []).map((p) => { const found = p.$ref ? doc.components.parameters[p.$ref.split('/').pop() ?? ''] : p; if (!found) throw new Error(`Unknown parameter in ${name}`); return found })
  const good = Object.keys(raw.responses).find((s) => s.startsWith('2'))
  if (!good) throw new Error(`No good answer in the contract of ${name}`)
  const answer = raw.responses[good]?.content, answerSchema = jsonOf(answer), bodySchema = jsonOf(raw.requestBody?.content)

  // Made at the first use: 169 operations at once would slow every start.
  const made = new Map<string, ValidateFunction>(), check = (part: string, make: () => ValidateFunction) => { const c = made.get(part) ?? make(); made.set(part, c); return c }
  const object = (where: 'path' | 'query') => { const mine = params.filter((p) => p.in === where); return { type: 'object', additionalProperties: false, properties: Object.fromEntries(mine.map((p) => [p.name, outside(p.schema)])), required: mine.filter((p) => p.required).map((p) => p.name) } }
  const op: Operation = {
    name, method, path: address, status: Number(good), isPublic: (raw.security ?? []).some((s) => !Object.keys(s).length), by: (raw.security ?? []).flatMap((s) => Object.keys(s)), permission: raw['x-permission'],
    needsKey: params.some((p) => p.name === 'Idempotency-Key'), isStream: Boolean(answer?.['text/event-stream']),
    wrongIn(part, value) {
      if (part === 'body') {
        if (value === undefined || !bodySchema) return value !== undefined || raw.requestBody?.required ? [{ field: '', rule: bodySchema ? 'required' : 'noBody' }] : []
        const c = check(part, () => strict.compile(outside(bodySchema)))
        return c(value) ? [] : wrongs(c.errors)
      }
      const c = check(part, () => loose.compile(object(part)))
      return c(value) ? [] : wrongs(c.errors)
    },
    wrongAnswer(value) {
      if (!answerSchema) return value === undefined ? [] : ['an answer without content was expected']
      const c = check('answer', () => strict.compile(outside(answerSchema)))
      return c(value) ? [] : wrongs(c.errors).map((w) => `${w.field || 'answer'}: ${w.rule}`)
    },
  }
  known.set(name, op)
  return op
}
/** Every name, for tests. */
export const operations = () => Object.entries(doc.paths).flatMap(([address, methods]) => Object.keys(methods).map((m) => `${m.toUpperCase()} ${address}`))
