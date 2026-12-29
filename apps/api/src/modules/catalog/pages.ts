import { DomainError } from '../../errors.ts'

/** Hits by name first, then as on the menu. */
export type Place = [rank: number, sort: number, id: string]
export const after = (a: Place, b: Place) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)
export const toCursor = (p: Place) => Buffer.from(JSON.stringify(p)).toString('base64url')
export function fromCursor(text: string): Place {
  try {
    const p: unknown = JSON.parse(Buffer.from(text, 'base64url').toString())
    if (Array.isArray(p) && p.length === 3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && typeof p[2] === 'string') return p as Place
  } catch { /* the same answer as below */ }
  throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'cursor', rule: 'cursor' }] })
}
