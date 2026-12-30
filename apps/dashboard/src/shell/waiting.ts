import { useEffect, useState } from 'react'
import { useAskedBranch, useCan, useWorld } from '@/lib/store'
import { usePlaces } from '@/lib/places'
import { fromServer } from '@/lib/server'
import { staffApi as api, useStaff } from '@/lib/staff'

export type Waiting = Partial<Record<string, number>>
const EVERY = 20_000
/** How many things wait on a page, for the numbers in the list of pages. */
export function useWaiting(): Waiting {
  const w = useWorld(), can = useCan(), { me } = useStaff(), { here } = usePlaces(), asked = useAskedBranch(), [found, setFound] = useState<Waiting>({})
  const branchId = here?.branch.id, orders = can('orders.accept'), calls = can('tables.serve'), refunds = can('refunds.approve'), support = can('support.manage')
  useEffect(() => {
    if (!fromServer || !me || !branchId) return
    const off = new AbortController(), { signal } = off
    const read = async () => {
      const [a, b, c, d, e, f] = await Promise.all([
        orders ? api.get('/staff/orders', { query: { branchId, status: 'PENDING', limit: 100 }, signal }) : undefined, calls ? api.get('/staff/service-requests', { query: { branchId }, signal }) : undefined,
        refunds ? api.get('/staff/refunds', { query: { branchId, status: 'REQUESTED', limit: 100 }, signal }) : undefined,
        support ? api.get('/staff/tickets', { query: { open: true, limit: 100 }, signal }) : undefined, support ? api.get('/staff/reviews', { query: { status: 'PENDING', limit: 100 }, signal }) : undefined,
        refunds ? api.get('/staff/payments', { query: { branchId, toSendBack: true, limit: 100 }, signal }) : undefined,
      ])
      // A round at a table is approved by the waiter, not at the desk.
      setFound({ '/dashboard/desk': a?.items.filter((o) => o.order.fulfilment !== 'DINE_IN').length ?? 0, '/dashboard/waiter': b?.items.length ?? 0, '/dashboard/money': (c?.items.length ?? 0) + (f?.items.length ?? 0), '/dashboard/support': (d?.items.filter((x) => x.status === 'OPEN').length ?? 0) + (e?.items.length ?? 0) })
    }
    // Without an answer the old numbers stay. The page itself says that the server is away.
    const again = () => { if (document.visibilityState === 'visible') read().catch(() => undefined) }
    again()
    const timer = setInterval(again, EVERY)
    return () => { off.abort(); clearInterval(timer) }
  }, [me, branchId, asked, orders, calls, refunds, support])
  if (fromServer) return found
  return { '/dashboard/desk': w.orders.filter((o) => o.status === 'PENDING' && o.source === 'APP').length, '/dashboard/waiter': w.calls.filter((c) => !c.done).length, '/dashboard/money': w.refunds.filter((r) => r.status === 'REQUESTED').length }
}
