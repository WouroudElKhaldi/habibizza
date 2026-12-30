import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { branchName, worldFromServer, type Order, type Role, type ServerFacts, type Staff, type World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { placeIn, readPlaces } from '@/lib/places'
import { askedBranch } from '@/lib/store'
import { onceKey, staffApi as api } from '@/lib/staff'
import { refundFromServer } from './money-from-server'
import { orderFromServer, ticketsFromServer } from './orders-from-server'

/** Staff pages have their own look. */
const noLook = { theme: { tokens: {} }, home: { sections: [] } } as unknown as Pick<ServerFacts, 'theme' | 'home'>

type Part = Pick<World, 'branch' | 'branches' | 'products' | 'soldOut' | 'soldOutProducts' | 'settings'> & Pick<Partial<World>, 'hours'>
/** The branch and its menu, for the pages where the work is done. They change rarely, so they are kept for a minute. */
export function service() {
  let kept: { until: number; asked: string; part: Part } | undefined
  return {
    forget: () => { kept = undefined },
    async read(w: World, signal: AbortSignal): Promise<Part> {
      const asked = `${askedBranch() ?? ''} ${branchName(w)[0]}`
      if (kept && kept.asked === asked && kept.until > Date.now()) return kept.part
      const [restaurant, all] = await Promise.all([api.get('/restaurant', { signal }), readPlaces(signal)])
      const mine = placeIn(all, w)
      if (!mine) throw new ApiError('FORBIDDEN', 403, 'This person works in no branch')
      const menu = await api.get('/menu', { query: { branchId: mine.branch.id }, signal })
      const s = worldFromServer({ restaurant, menu, branches: all.map((b) => b.branch), ...noLook }, mine.branch.id)
      const part: Part = { branch: s.branch, branches: s.branches, products: s.products, soldOut: s.soldOut, soldOutProducts: s.soldOutProducts, settings: { ...s.settings, autoRejectMin: mine.acceptTimeoutMin, approveFirstRound: mine.approveFirstRound, whishQrText: mine.whishQrText ?? '' }, ...(s.hours ? { hours: s.hours } : {}) }
      kept = { until: Date.now() + 60_000, asked, part }
      return part
    },
  }
}
/** Answers that change rarely are asked once a minute, not after every event. Ask without a signal: whoever leaves must not take the answer away from the next one. The server checks every right again anyway. */
export function kept() {
  const all = new Map<string, { until: number; answer: Promise<unknown> }>()
  const ask = <T>(name: string, question: () => Promise<T>): Promise<T> => {
    const old = all.get(name)
    if (old && old.until > Date.now()) return old.answer as Promise<T>
    const answer = question()
    all.set(name, { until: Date.now() + 60_000, answer })
    answer.catch(() => all.delete(name))
    return answer
  }
  return Object.assign(ask, { forget: () => all.clear() })
}
const SOON = 6_000
/** Hears at once what happened in this branch. An event only says that something changed; the page asks again. */
export function follow(branch: () => string, again: () => void, menuChanged: () => void, line: '/staff/orders/events' | '/staff/deliveries/events' = '/staff/orders/events') {
  let first = true, later: ReturnType<typeof setTimeout> | undefined
  const stop = api.listen(`${line}?branchId=${branch()}`, {
    event: (e) => {
      // The server keeps the menu of the guests for five seconds, so it is asked once more after that.
      if (e.event === 'menu.availability') { menuChanged(); clearTimeout(later); later = setTimeout(() => { menuChanged(); again() }, SOON) }
      again()
    },
    // Back after a break: something may have been missed.
    open: () => { if (!first) again(); first = false },
  })
  return () => { clearTimeout(later); stop() }
}
const strange = (type: string) => new ApiError('FORBIDDEN', 403, `This page cannot send ${type}`)

export function kitchenSource(): Source {
  const place = service()
  let branchId = '', stock = new Map<string, string>()
  /** Dishes that were switched here a moment ago: the menu says it a little later. */
  const switched = new Map<string, { off: boolean; until: number }>()
  return {
    async load(w, signal) {
      const part = await place.read(w, signal)
      branchId = part.branch
      const [{ items: things }, queue] = await Promise.all([api.get('/staff/ingredients', { query: { branchId }, signal }), api.get('/staff/kitchen/queue', { query: { branchId }, signal })])
      stock = new Map(things.map((i) => [i.key, i.id]))
      const gone = new Set(part.soldOutProducts)
      for (const [id, s] of switched) if (s.until < Date.now()) switched.delete(id); else if (s.off) gone.add(id); else gone.delete(id)
      return { ...part, soldOut: things.filter((i) => !i.isAvailable).map((i) => i.key), soldOutProducts: [...gone], orders: ticketsFromServer(queue.items) }
    },
    listen: (again) => follow(() => branchId, again, place.forget),
    async change(a) {
      if (a.type === 'line.stage') { await onceKey(a, (key) => api.post('/staff/kitchen/items/{id}/stage', { path: { id: a.lineId }, body: { stage: a.stage }, key })); return }
      if (a.type === 'stock.set') {
        const id = stock.get(a.key)
        if (!id) throw new ApiError('NOT_FOUND', 404, a.key)
        await api.patch('/staff/ingredients/{id}/availability', { path: { id }, body: { branchId, isAvailable: !a.off } }); return
      }
      if (a.type === 'product.stock') { await api.patch('/staff/products/{id}/availability', { path: { id: a.productId }, body: { branchId, isAvailable: !a.off } }); switched.set(a.productId, { off: a.off, until: Date.now() + SOON }); return }
      throw strange(a.type)
    },
  }
}

const running = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'] as const
const riderRole: Role = { id: 'rider', key: 'rider', name: 'Rider', home: 'RIDER', permissions: [], system: true }
/** The orders that are not finished, all pages of them. */
export async function openOrders(branchId: string, signal: AbortSignal) {
  const rows: Schemas['StaffOrder'][] = [], page = async (status: (typeof running)[number], cursor?: string): Promise<void> => { const r = await api.get('/staff/orders', { query: { branchId, status, limit: 100, ...(cursor ? { cursor } : {}) }, signal }); rows.push(...r.items); if (r.nextCursor) await page(status, r.nextCursor) }
  await Promise.all(running.map((s) => page(s)))
  // One that moved on between two questions came twice: the newer one counts.
  return [...rows.reduce((m, r) => { const old = m.get(r.order.id); return !old || old.version < r.version ? m.set(r.order.id, r) : m }, new Map<string, Schemas['StaffOrder']>()).values()]
}

/** What runs now, and the refunds that wait. The figures come from the reports. */
export function overviewSource(): Source {
  const place = service()
  let branchId = '', watches = false
  return {
    async load(w, signal) {
      const part = await place.read(w, signal), me = await api.get('/staff/me', { signal }), may = (p: string) => me.permissions.includes(p)
      branchId = part.branch; watches = may('orders.read')
      const [found, refunds] = await Promise.all([may('orders.read') ? openOrders(branchId, signal) : [], may('refunds.approve') ? api.get('/staff/refunds', { query: { branchId, status: 'REQUESTED', limit: 100 }, signal }) : { items: [] }])
      return { ...part, orders: found.map((r): Order => orderFromServer(r, part.settings.prepMin)), refunds: refunds.items.map(refundFromServer), payments: [] }
    },
    // Marketing sees figures and no orders.
    listen: (again) => (watches ? follow(() => branchId, again, place.forget) : () => undefined),
    change: (a) => Promise.reject(strange(a.type)),
  }
}
export function deskSource(): Source {
  const place = service()
  let branchId = '', rows = new Map<string, Schemas['StaffOrder']>()
  const row = (id: string) => { const r = rows.get(id); if (!r) throw new ApiError('NOT_FOUND', 404, id); return r }
  return {
    async load(w, signal) {
      const part = await place.read(w, signal), me = await api.get('/staff/me', { signal })
      branchId = part.branch
      const [found, riders] = await Promise.all([openOrders(branchId, signal), me.permissions.includes('deliveries.assign') ? api.get('/staff/riders', { query: { branchId }, signal }) : { items: [] }])
      rows = new Map(found.map((r) => [r.order.id, r]))
      return {
        ...part, orders: found.map((r): Order => orderFromServer(r, part.settings.prepMin)), roles: [riderRole],
        staff: riders.items.map((r): Staff => ({ id: r.id, name: r.fullName, email: '', title: '', status: 'ACTIVE', roleIds: [riderRole.id], overrides: [], onShift: r.onShift })),
      }
    },
    listen: (again) => follow(() => branchId, again, place.forget),
    async change(a) {
      switch (a.type) {
        case 'order.accept': await onceKey(a, (key) => api.post('/staff/orders/{id}/accept', { path: { id: a.id }, body: { prepMinutes: a.minutes }, key })); return
        case 'order.reject': await onceKey(a, (key) => api.post('/staff/orders/{id}/reject', { path: { id: a.id }, body: { reason: a.reason }, key })); return
        case 'order.stop': await onceKey(a, (key) => api.post('/staff/orders/{id}/cancel', { path: { id: a.id }, body: { reason: a.reason }, key })); return
        case 'order.handover': { const { version } = row(a.id); await onceKey({ ...a, version }, (key) => api.post('/staff/orders/{id}/status', { path: { id: a.id }, body: { to: 'DELIVERED', version }, key })); return }
        case 'qr.confirm': {
          const p = row(a.orderId ?? '').payments.find((x) => x.method === 'WHISH_QR' && ['PENDING', 'REQUIRES_ACTION'].includes(x.status))
          if (!p) throw new ApiError('ORDER_STATE_INVALID', 409, 'Nothing waits to be confirmed')
          await onceKey({ ...a, payment: p.id }, (key) => api.post('/staff/payments/{id}/confirm', { path: { id: p.id }, key })); return
        }
        case 'delivery.assign': {
          const id = row(a.orderId).delivery?.id
          if (!id) throw new ApiError('NOT_FOUND', 404, a.orderId)
          await onceKey(a, (key) => api.post('/staff/deliveries/{id}/assign', { path: { id }, body: { riderUserId: a.riderId }, key })); return
        }
        default: throw strange(a.type)
      }
    },
  }
}
