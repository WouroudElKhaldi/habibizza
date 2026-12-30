import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Look } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'
import { lookFromServer, lookToServer } from './look-from-server'
import { service } from './work-source'

type Theme = Schemas['Theme']
/** The look of the app on the server. There is one draft that everybody works on; what was published stays as it was. */
export function looksSource(): Source {
  const place = service()
  let draft: Theme | undefined, live: Theme | undefined, past: Theme[] = []
  const look = (t: Theme): Look => lookFromServer(t, live)
  async function saveDraft(l: Look) {
    const body = lookToServer(l, draft?.name ?? `Look of ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}`)
    draft = draft ? await api.patch('/staff/themes/{id}', { path: { id: draft.id }, body }) : await api.post('/staff/themes', { body })
  }
  const publish = (id: string) => api.post('/staff/themes/{id}/publish', { path: { id }, key: crypto.randomUUID() })
  return {
    async load(w, signal) {
      const [part, { items }] = await Promise.all([place.read(w, signal), api.get('/staff/themes', { signal })]), when = (t: Theme) => Date.parse(t.publishedAt ?? '') || 0
      live = items.find((t) => t.status === 'PUBLISHED'); draft = items.find((t) => t.status === 'DRAFT'); past = items.filter((t) => t.status === 'ARCHIVED').sort((a, b) => when(b) - when(a))
      if (!live) throw new ApiError('INTERNAL_ERROR', 500, 'No look is published')
      return { ...part, look: { live: look(live), draft: look(draft ?? live), past: past.map((t) => ({ at: when(t), by: t.publishedBy ?? t.name, look: look(t) })) } }
    },
    async change(a) {
      if (a.type === 'look.draft') return saveDraft(a.look)
      if (a.type === 'look.publish') { if (!draft) throw new ApiError('NOT_FOUND', 404, 'No draft'); await publish(draft.id); return }
      if (a.type === 'look.back') {
        const last = past[0]
        if (!last) throw new ApiError('NOT_FOUND', 404, 'Nothing was published before')
        const l = look(last)
        await publish(last.id)
        // As the button says: the draft is replaced by it.
        if (draft) await saveDraft(l)
        return
      }
      throw new ApiError('FORBIDDEN', 403, `The looks page cannot send ${a.type}`)
    },
  }
}
