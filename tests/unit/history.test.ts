import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { actionText, actionWords, detailText } from '../../apps/dashboard/src/office/history'

const root = new URL('../../apps/api/src/', import.meta.url)
const source = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.includes('generated')).map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8')).join('\n')
const money = (minor: number) => `$${(minor / 100).toFixed(2)}`

it('every action the server writes down has words in both languages', () => {
  const calls = [...source.matchAll(/(?:record|log|note|keep)\((?:this\.db|db|tx|branchId|b\.id|id)?,? ?(?:\{ action: )?((?:[^,'`]{0,60}\? )?'[a-zA-Z_]+\.[a-zA-Z_-]+'(?: : '[a-zA-Z_]+\.[a-zA-Z_-]+')?)/g)].flatMap((m) => [...(m[1] ?? '').matchAll(/'([^']+)'/g)].map((x) => x[1] ?? ''))
  expect(calls.length).toBeGreaterThan(40)
  expect([...new Set(calls)].filter((a) => !actionWords[a])).toEqual([])
  expect(Object.values(actionWords).filter(([, ar]) => !/[\u0600-\u06ff]/.test(ar))).toEqual([])
})
it('says what changed, and nothing for a machine', () => {
  expect(detailText('Order 1042', { from: 'PENDING', to: 'CONFIRMED' }, money)[0]).toBe('Order 1042 · waiting → accepted')
  expect(detailText(null, { role: { from: 'Host', to: 'Hostess' }, added: ['tables.read'], removed: [] }, money)[0]).toBe('Host → Hostess')
  expect(detailText('Maya', { status: { from: 'ACTIVE', to: 'ACTIVE' }, jobTitle: { from: 'a', to: 'b' }, email: '(hidden)' }, money)[0]).toBe('Maya')
  expect(detailText(null, { table: '7', writtenOffMinor: '1250', reason: 'Left' }, money)[0]).toBe('7 · Left · $12.50')
  expect(detailText(null, { id: '019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01' }, money)[0]).toBe('')
  expect(detailText('Diavola', { from: { S: 900, M: 1200 }, to: { S: 950, M: 1200, L: 1500 } }, money)[0]).toBe('Diavola · S $9.00 → $9.50 · L $15.00')
  expect(actionText('payment.alarm.twice')[0]).toBe('A payment needs a look')
})
