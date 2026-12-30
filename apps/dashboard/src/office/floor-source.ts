import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { wishOf, type Address, type Drawer, type Line, type Order, type Payment, type Product, type World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { onceKey, staffApi as api } from '@/lib/staff'
import { dayStarts, drawerFromServer } from './money-from-server'
import { orderFromServer } from './orders-from-server'
import { planOf, tablesOf } from './plan-source'
import { callFromServer, partyFromServer, phoneOut } from './tables-from-server'
import { follow, kept, openOrders, service } from './work-source'

const today = () => dayStarts(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(new Date()))
const nothing = <T,>(e: unknown): T[] => { if (e instanceof ApiError && e.status === 404) return []; throw e }
const paidBy = (r: Schemas['StaffOrder'], id: string): Payment[] => r.payments.filter((p) => p.status === 'CAPTURED').map((p) => ({ id: p.id, orderId: id, at: Date.now(), label: `Order ${r.order.orderNumber}`, method: p.method as Payment['method'], status: 'CAPTURED', by: '', refundedMinor: 0, amountMinor: p.amountMinor, tipMinor: 0 }))

/** The tables with everything on them. `till`: also the orders to collect and to deliver, and the tables that paid today. */
function floor(till: boolean): Source {
  const place = service(), rarely = kept()
  let branchId = '', me = '', products: Product[] = [], closedTable: Schemas['TableSession'] | undefined, closedDrawer: Drawer | undefined, halfway: string | undefined
  /** The screen names what it makes before the server does. From then on the screen keeps its own name for it. */
  const real = new Map<string, string>(), shown = new Map<string, string>()
  const name = (mine: string, theirs: string) => { real.set(mine, theirs); shown.set(theirs, mine) }, out = (id: string) => real.get(id) ?? id, back = (id: string) => shown.get(id) ?? id
  const items = (lines: Line[]) => lines.map((l) => {
    const wish = wishOf(products, l)
    if (!wish) throw new ApiError('ITEM_UNAVAILABLE', 409, 'This dish is no longer on the menu')
    return { ...wish, ...(l.guestId ? { guestId: l.guestId } : {}) }
  })
  const address = (a: Address): Schemas['AddressInput'] => {
    if (a.latitude === undefined || a.longitude === undefined) throw new ApiError('OUT_OF_ZONE', 422, 'No spot on the map')
    return { label: a.label, line1: a.line1, area: a.area, city: a.city, countryCode: 'LB', latitude: a.latitude, longitude: a.longitude }
  }
  const target = (a: { orderId?: string; shareId?: string }) => (a.shareId ? { billShareId: out(a.shareId) } : { orderId: out(a.orderId ?? '') })
  return {
    async load(w, signal) {
      const [part, who] = await Promise.all([place.read(w, signal), rarely('me', () => api.get('/staff/me'))]), may = (p: string) => who.permissions.includes(p)
      branchId = part.branch; me = who.id; products = part.products
      const [plan, tables, parties, calls, orders, drawers] = await Promise.all([
        rarely(`plan ${branchId}`, () => planOf(branchId)), tablesOf(branchId, signal),
        may('tables.serve') || may('payments.take') ? api.get('/staff/table-sessions', { query: { branchId, ...(till ? { closedSince: today() } : {}) }, signal }) : { items: [] },
        may('tables.serve') ? api.get('/staff/service-requests', { query: { branchId }, signal }) : { items: [] },
        till && may('orders.read') ? openOrders(branchId, signal) : [],
        may('cash.shift') ? api.get('/staff/cash-shifts/current', { query: { branchId }, signal }).then((s) => [drawerFromServer(s, me)], nothing<Drawer>) : [],
      ])
      const list = parties.items.map((p) => partyFromServer(p))
      // The receipt of a table that was closed here a moment ago.
      if (closedTable && !list.some((p) => p.session.id === closedTable?.id)) list.push(partyFromServer(closedTable))
      for (const { session, payments } of list) { for (const s of [...session.shares, ...payments]) s.id = back(s.id) }
      const others = orders.filter((r) => r.order.fulfilment !== 'DINE_IN')
      return {
        ...part, plan, tables, sessions: Object.fromEntries(list.map((p) => [p.session.id, p.session])), calls: calls.items.map((c) => { const call = callFromServer(c); return call.shareId ? { ...call, shareId: back(call.shareId) } : call }),
        orders: [...list.flatMap((p) => p.orders), ...others.map((r): Order => ({ ...orderFromServer(r, part.settings.prepMin), id: back(r.order.id) }))],
        payments: [...list.flatMap((p) => p.payments), ...others.flatMap((r) => paidBy(r, back(r.order.id)))],
        drawers: [...drawers, ...(closedDrawer ? [closedDrawer] : [])],
        staff: [{ id: who.id, name: who.fullName, email: '', title: '', status: 'ACTIVE', roleIds: [], overrides: [], onShift: who.onShift }],
      } satisfies Partial<World>
    },
    listen: (again) => follow(() => branchId, again, () => { place.forget(); rarely.forget() }),
    async change(a) {
      switch (a.type) {
        case 'party.open': {
          const s = await onceKey(a, (key) => api.post('/staff/tables/{id}/session', { path: { id: a.tableId }, body: {}, key }))
          await onceKey({ ...a, guest: s.id }, (key) => api.post('/staff/table-sessions/{id}/guests', { path: { id: s.id }, body: { displayName: a.name.trim() }, key })); return
        }
        case 'guest.add': await onceKey(a, (key) => api.post('/staff/table-sessions/{id}/guests', { path: { id: a.sessionId }, body: { displayName: a.name.trim() }, key })); return
        case 'party.approve': await onceKey(a, (key) => api.post('/staff/table-sessions/{id}/approve', { path: { id: a.sessionId }, key })); return
        case 'party.move': await onceKey(a, (key) => api.post('/staff/table-sessions/{id}/move', { path: { id: a.sessionId }, body: { tableId: a.tableId }, key })); return
        case 'party.close': closedTable = await onceKey(a, (key) => api.post('/staff/table-sessions/{id}/close', { path: { id: a.sessionId }, body: a.reason ? { reason: a.reason } : {}, key })); return
        case 'call.done': await api.post('/staff/service-requests/{id}/done', { path: { id: a.id } }); return
        case 'line.stage': await onceKey(a, (key) => api.post('/staff/order-items/{id}/served', { path: { id: a.lineId }, key })); return
        case 'line.void': await onceKey(a, (key) => api.post('/staff/orders/{id}/adjustments', { path: { id: out(a.orderId) }, body: { type: a.gift ? 'COMP' : 'VOID', orderItemId: a.lineId, reason: a.reason }, key })); return
        case 'order.discount': await onceKey(a, (key) => api.post('/staff/orders/{id}/adjustments', { path: { id: out(a.orderId) }, body: { type: 'DISCOUNT', amountMinor: a.amountMinor, reason: a.reason }, key })); return
        case 'staff.order': {
          const phone = phoneOut(a.contact.phone), body: Schemas['StaffOrderCreate'] = {
            branchId, fulfilment: a.fulfilment, items: items(a.lines), ...(a.sessionId ? { tableSessionId: a.sessionId } : { contact: { name: a.contact.name, ...(phone ? { phone } : {}) }, paymentMethod: a.fulfilment === 'DELIVERY' ? 'CASH_ON_DELIVERY' as const : 'CASH_ON_PICKUP' as const }), ...(a.address ? { address: address(a.address) } : {}),
          }
          name(a.id, (await onceKey(a, (key) => api.post('/staff/orders', { body, key }))).order.id); return
        }
        case 'order.handover': {
          const id = out(a.id), { version } = await api.get('/staff/orders/{id}', { path: { id } })
          await onceKey({ ...a, version }, (key) => api.post('/staff/orders/{id}/status', { path: { id }, body: { to: 'DELIVERED', version }, key })); return
        }
        case 'share.make': {
          const { mode } = a, whole = mode === 'FULL' || mode === 'AMOUNT'
          const body: Schemas['ShareInput'] = { mode, ...(!whole && a.guestId ? { guestId: a.guestId } : {}), ...(a.items ? { orderItems: a.items.map((i) => ({ orderItemId: i.lineId, splitWith: i.splitWith })) } : {}), ...(a.people ? { people: a.people } : {}), ...(a.amountMinor ? { amountMinor: a.amountMinor } : {}) }
          name(a.shareId, (await onceKey(a, (key) => api.post('/staff/table-sessions/{id}/shares', { path: { id: a.sessionId }, body, key }))).id); return
        }
        case 'share.drop': await api.delete('/staff/table-sessions/{id}/shares/{shareId}', { path: { id: a.sessionId, shareId: out(a.shareId) } }); return
        case 'cash.take': {
          const tendered = (['USD', 'LBP'] as const).filter((c) => a.tendered[c] > 0).map((currency) => ({ currency, amountMinor: a.tendered[currency] }))
          await onceKey(a, (key) => api.post('/staff/payments/cash', { body: { ...target(a), tendered, changeCurrency: a.changeIn }, key })); return
        }
        case 'qr.confirm': await onceKey(a, (key) => api.post('/staff/payments/qr', { body: target(a), key })); return
        case 'drawer.open': await onceKey(a, (key) => api.post('/staff/cash-shifts', { body: { branchId, openingFloat: { USD: String(a.float.USD), LBP: String(a.float.LBP) } }, key })); closedDrawer = undefined; return
        case 'drawer.move':
          // The server writes one currency at a time.
          // When the second did not work, the next try leaves out the first.
          for (const currency of ['USD', 'LBP'] as const) if (a.cash[currency] > 0 && halfway !== `${currency}${JSON.stringify(a)}`) { await onceKey({ ...a, currency }, (key) => api.post('/staff/cash-shifts/current/movements', { body: { type: a.kind === 'IN' ? 'PAY_IN' : 'PAY_OUT', amountMinor: a.cash[currency], currency, reason: a.note }, key })); halfway = `${currency}${JSON.stringify(a)}` }
          halfway = undefined; return
        case 'drawer.close': closedDrawer = drawerFromServer(await onceKey(a, (key) => api.post('/staff/cash-shifts/current/close', { body: { countedCash: { USD: String(a.counted.USD), LBP: String(a.counted.LBP) } }, key })), me); return
        case 'staff.shift': await (a.on ? api.post('/staff/shifts/clock-in') : api.post('/staff/shifts/clock-out')); rarely.forget(); return
        default: throw new ApiError('FORBIDDEN', 403, `This page cannot send ${a.type}`)
      }
    },
  }
}
export const waiterSource = () => floor(false)
export const tillSource = () => floor(true)
