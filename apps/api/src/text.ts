import { DomainError } from './errors.ts'

/** The answer when one field is wrong in a way that openapi.yaml cannot say. */
export const wrong = (field: string, rule: string) => new DomainError('VALIDATION_FAILED', { fields: [{ field, rule }] })
/** Typed text as it is saved: no spaces around it, one way to write each letter, and nothing invisible that breaks a list or a receipt. New lines may stay. */
export function clean<T>(value: T, field = ''): T {
  if (typeof value === 'string') {
    if (/[^\P{Cc}\n]/u.test(value)) throw wrong(field, 'text')
    return value.normalize('NFC').trim() as T
  }
  const inside = (k: string | number) => (field ? `${field}.${k}` : String(k))
  if (Array.isArray(value)) return value.map((v: unknown, i) => clean(v, inside(i))) as T
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v, inside(k))])) as T
  return value
}
/** An emptied field is saved as nothing. */
export const orNothing = (text: string | undefined) => (text === '' ? null : text)
