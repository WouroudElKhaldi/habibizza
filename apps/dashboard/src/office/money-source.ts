import { ApiError } from '@hbz/contracts/src/client'
import type { Staff } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { onceKey, staffApi as api } from '@/lib/staff'
import { drawerFromServer, paymentFromServer, refundFromServer } from './money-from-server'
import { branchesNow } from './people-source'

const PAGE = 50
/** Payments, refunds and drawers of this branch, as far as this person may see them. */
export function moneySource(): Source {
  let pages = 1, more = false
  /** As many parts of a list as were asked for. */
  async function read<T>(part: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor?: string | null }>): Promise<T[]> {
    const items: T[] = []
    let cursor: string | undefined
    for (let i = 0; i < pages; i++) { const r = await part(cursor); items.push(...r.items); cursor = r.nextCursor ?? undefined; if (!cursor) return items }
    more = true
    return items
  }
  return {
    async load(w, signal) {
      const [me, where] = await Promise.all([api.get('/staff/me', { signal }), branchesNow(w, signal)]), may = (p: string) => me.permissions.includes(p), branchId = where.branch
      const query = (cursor: string | undefined) => ({ branchId, limit: PAGE, ...(cursor ? { cursor } : {}) })
      more = false
      const own = () => api.get('/staff/cash-shifts/current', { query: { branchId }, signal }).then(({ drawer }) => (drawer ? [drawerFromServer(drawer, me.id)] : []))
      const [payments, refunds, watched, mine] = await Promise.all([
        may('payments.read') ? read((c) => api.get('/staff/payments', { query: query(c), signal })) : [],
        may('refunds.request') || may('refunds.approve') ? read((c) => api.get('/staff/refunds', { query: query(c), signal })) : [],
        may('audit.read') ? read((c) => api.get('/staff/cash-shifts', { query: query(c), signal })) : [],
        !may('audit.read') && may('cash.shift') ? own() : [],
      ])
      const names = new Map([[me.id, me.fullName], ...refunds.flatMap((r) => [r.requestedBy, r.decidedBy]).filter((p) => p !== null).map((p) => [p.id, p.fullName] as const), ...watched.map((s) => [s.cashier.id, s.cashier.fullName] as const)])
      return {
        ...where, payments: payments.map(paymentFromServer), refunds: refunds.map(refundFromServer), drawers: [...watched.map((s) => drawerFromServer(s, s.cashier.id)), ...mine],
        staff: [...names].map(([id, name]): Staff => ({ id, name, email: '', title: '', status: 'ACTIVE', roleIds: [], overrides: [], onShift: false })),
      }
    },
    more: () => (more ? () => { pages++ } : undefined),
    async change(a) {
      if (a.type === 'refund.ask') { await onceKey(a, (key) => api.post('/staff/payments/{id}/refunds', { path: { id: a.paymentId }, body: { amountMinor: a.amountMinor, reason: a.reason }, key })); return }
      if (a.type === 'refund.decide') { const path = { id: a.id }; await onceKey(a, (key) => a.ok ? api.post('/staff/refunds/{id}/approve', { path, key }) : api.post('/staff/refunds/{id}/deny', { path, body: { reason: a.reason ?? '' }, key })); return }
      if (a.type === 'refund.done') { await onceKey(a, (key) => api.post('/staff/refunds/{id}/done', { path: { id: a.id }, body: { reference: a.reference }, key })); return }
      if (a.type === 'drawer.closeFor') { await onceKey(a, (key) => api.post('/staff/cash-shifts/{id}/close', { path: { id: a.id }, body: { countedCash: { USD: String(a.counted.USD), LBP: String(a.counted.LBP) }, reason: a.reason }, key })); return }
      throw new ApiError('FORBIDDEN', 403, `The money page cannot send ${a.type}`)
    },
  }
}
