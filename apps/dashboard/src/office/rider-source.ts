import { ApiError } from '@hbz/contracts/src/client'
import type { Source } from '@/lib/connect'
import { onceKey, staffApi as api } from '@/lib/staff'
import { tripFromServer } from './rider-from-server'
import { follow, kept, service } from './work-source'

/** The trips of this rider. Whoever gives them out sees those of everybody in the branch. */
export function riderSource(): Source {
  const place = service(), rarely = kept()
  let branchId = ''
  return {
    async load(w, signal) {
      const [part, me] = await Promise.all([place.read(w, signal), rarely('me', () => api.get('/staff/me'))])
      branchId = part.branch
      const { items, today } = await api.get('/staff/deliveries', { query: { branchId }, signal })
      return {
        ...part, orders: items.filter((d) => d.status !== 'UNASSIGNED').map((d) => tripFromServer(d, me.id)), ...(today ? { carried: today } : {}),
        staff: [{ id: me.id, name: me.fullName, email: '', title: '', status: 'ACTIVE', roleIds: [], overrides: [], onShift: me.onShift }],
      }
    },
    listen: (again) => follow(() => branchId, again, place.forget, '/staff/deliveries/events'),
    async change(a) {
      if (a.type === 'staff.shift') { await (a.on ? api.post('/staff/shifts/clock-in') : api.post('/staff/shifts/clock-out')); rarely.forget(); return }
      if (a.type !== 'delivery.step') throw new ApiError('FORBIDDEN', 403, `This page cannot send ${a.type}`)
      await onceKey(a, (key) => api.post('/staff/deliveries/{id}/status', { path: { id: a.orderId }, body: { to: a.step, ...(a.code ? { handoverCode: a.code } : {}), ...(a.reason ? { failureReason: a.reason } : {}) }, key }))
    },
  }
}
