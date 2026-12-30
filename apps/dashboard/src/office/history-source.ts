import type { Schemas } from '@hbz/contracts'
import { formatMoney, type Audit, type World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'
import { actionText, detailText, word } from './history'
import { branchesNow } from './people-source'

const PAGE = 100
/** The history on the server. It only reads: there is nothing to send. */
export function historySource(): Source {
  let pages = 1, more = false
  const line = (x: Schemas['AuditPage']['items'][number], w: World): Audit => {
    const what = actionText(x.action), detail = detailText(x.about, x.changes as Record<string, unknown> | null, (minor, lang, currency) => formatMoney(minor, currency ?? w.settings.currency, lang)), by = word(x.actor)
    return { id: x.id, at: Date.parse(x.createdAt), by: by[0], what: what[0], detail: detail[0], ar: { by: by[1], what: what[1], detail: detail[1] }, ...(x.branchId ? { branch: x.branchId } : {}) }
  }
  return {
    async load(w, signal) {
      const items: Schemas['AuditPage']['items'] = []
      let cursor: string | null | undefined
      for (let i = 0; i < pages; i++) { const r = await api.get('/staff/audit-logs', { query: { limit: PAGE, ...(cursor ? { cursor } : {}) }, signal }); items.push(...r.items); cursor = r.nextCursor; if (!cursor) break }
      more = !!cursor
      return { ...(await branchesNow(w, signal)), audit: items.map((x) => line(x, w)) }
    },
    change: () => Promise.reject(new Error('Nobody can change the history')),
    more: () => (more ? () => { pages++ } : undefined),
  }
}
