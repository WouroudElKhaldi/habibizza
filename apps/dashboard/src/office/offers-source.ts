import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Promo } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'

type Row = { offer: Schemas['Promotion']; codes: Schemas['CouponList']['items'] }
/** The server counts percent in hundredths: 12.5% is 1250. */
const HUNDRED = 100
const codeNow = (r: Row) => r.codes.find((c) => c.isActive)
function promo(r: Row): Promo {
  const { offer: o } = r, c = codeNow(r)
  return {
    id: o.id, name: o.name ?? '', type: o.type ?? 'PERCENTAGE', value: o.type === 'PERCENTAGE' ? (o.value ?? 0) / HUNDRED : o.value ?? 0, minSubtotalMinor: o.minSubtotalMinor ?? 0, active: o.isActive ?? true, ...(o.endsAt ? { endsAt: Date.parse(o.endsAt) } : {}),
    ...(o.usedCount === undefined ? {} : { used: o.usedCount }),
    ...(o.isAutomatic ? {} : { code: c?.code ?? '', used: c?.redeemedCount ?? 0, moreCodes: Math.max(0, r.codes.filter((x) => x.isActive).length - 1), ...(c?.maxRedemptions ? { limit: c.maxRedemptions } : {}) }),
  }
}

/** The page for offers and codes on the server. */
export function offersSource(): Source {
  let rows = new Map<string, Row>()
  /** A new offer is saved in two steps, the offer and its code. The next try goes on with the same one. */
  const born = new Map<string, Row>()
  async function save(p: Promo) {
    const old = rows.get(p.id) ?? born.get(p.id), code = p.code || undefined, had = old && codeNow(old)
    const body: Schemas['PromotionInput'] = {
      name: p.name.trim(), type: p.type, value: p.type === 'PERCENTAGE' ? Math.round(p.value * HUNDRED) : p.value, minSubtotalMinor: p.minSubtotalMinor, isActive: p.active,
      // An offer that waits for its code stays that way until it gets one.
      isAutomatic: !code && p.code !== '', startsAt: old?.offer.startsAt ?? new Date().toISOString(), ...(p.endsAt ? { endsAt: new Date(p.endsAt).toISOString() } : {}), ...(old?.offer.maxDiscountMinor === undefined ? {} : { maxDiscountMinor: old.offer.maxDiscountMinor }),
    }
    const offer = old ? await api.patch('/staff/promotions/{id}', { path: { id: old.offer.id }, body }) : await api.post('/staff/promotions', { body }), id = offer.id
    if (!rows.has(p.id)) born.set(p.id, { offer, codes: old?.codes ?? [] })
    const change = (c: string, x: Schemas['CouponChange']) => api.patch('/staff/promotions/{id}/coupons/{code}', { path: { id, code: c }, body: x })
    if (code && had?.code === code) { if ((had.maxRedemptions ?? undefined) !== p.limit) await change(code, { maxRedemptions: p.limit ?? null }); return }
    if (code) {
      if (old?.codes.some((c) => c.code === code)) await change(code, { isActive: true, maxRedemptions: p.limit ?? null })
      else await api.post('/staff/promotions/{id}/coupons', { path: { id }, body: { codes: [code], ...(p.limit ? { maxRedemptions: p.limit } : {}) } })
    }
    // The new code works before the old one stops.
    if (had) await change(had.code, { isActive: false })
  }
  return {
    async load(_w, signal) {
      const list = (await api.get('/staff/promotions', { signal })).items
      const all = await Promise.all(list.map(async (offer): Promise<Row> => ({ offer, codes: offer.isAutomatic ? [] : (await api.get('/staff/promotions/{id}/coupons', { path: { id: offer.id }, signal })).items })))
      rows = new Map(all.map((r) => [r.offer.id, r]))
      return { promos: all.map(promo) }
    },
    async change(a) {
      if (a.type !== 'promo.save') throw new ApiError('FORBIDDEN', 403, `The offers page cannot send ${a.type}`)
      await save(a.promo)
    },
  }
}
