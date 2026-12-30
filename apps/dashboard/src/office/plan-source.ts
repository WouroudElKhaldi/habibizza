import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Floor, Table } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'
import { branchesNow } from './people-source'

/** The code leads to the address the server gives: it knows where the table pages live. */
export const tableFromServer = (t: Schemas['DiningTable']): Table => ({ id: t.id, number: t.number, seats: t.seats, token: t.qrUrl.split('/').at(-1) ?? '', url: t.qrUrl, state: t.state, ...(t.sessionId ? { sessionId: t.sessionId } : {}) })
/** The floor plan and the tables of this branch. */
export async function planNow(branchId: string, signal: AbortSignal) {
  return { plan: await planOf(branchId, signal), tables: await tablesOf(branchId, signal) }
}
export async function planOf(branchId: string, signal?: AbortSignal) {
  // The plan first: tables that come in between are then newer than it, and saving is refused instead of taking them away.
  const plan = await api.get('/staff/branches/{id}/plan', { path: { id: branchId }, ...(signal ? { signal } : {}) })
  return { version: plan.version, floors: plan.floors as unknown as Floor[] }
}
export const tablesOf = async (branchId: string, signal: AbortSignal) => (await api.get('/staff/tables', { query: { branchId }, signal })).items.map(tableFromServer)
export function planSource(): Source {
  let branchId = '', known = new Set<string>()
  return {
    async load(w, signal) {
      const where = await branchesNow(w, signal), now = await planNow(where.branch, signal)
      branchId = where.branch; known = new Set(now.tables.map((t) => t.id))
      return { ...where, ...now }
    },
    async change(a) {
      if (a.type === 'plan.save') { await api.put('/staff/branches/{id}/plan', { path: { id: branchId }, body: { version: a.version, floors: a.floors as unknown as Schemas['FloorPlanInput']['floors'], tables: a.tables.map((t) => ({ ...t, number: t.number.trim() })) } }); return }
      if (a.type === 'table.save') { const { id, number, seats } = a.table, body = { branchId, number, seats }; await (known.has(id) ? api.patch('/staff/tables/{id}', { path: { id }, body }) : api.post('/staff/tables', { body })); return }
      if (a.type === 'table.newQr') { await api.post('/staff/tables/{id}/qr', { path: { id: a.tableId } }); return }
      throw new ApiError('FORBIDDEN', 403, `This page cannot send ${a.type}`)
    },
  }
}
