import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import type { Branch, Settings, World } from '@/lib/api'
import type { Source } from '@/lib/connect'
import { placeIn, readPlaces } from '@/lib/places'
import { staffApi as api } from '@/lib/staff'
import { setBranch } from '@/lib/store'

type Place = Schemas['StaffBranch']
const strange = (type: string) => new ApiError('FORBIDDEN', 403, `This page cannot send ${type}`)
const branchesOf = (places: Place[]) => places.map((p): Branch => ({ id: p.branch.id, name: [p.branch.name, p.branch.nameAr ?? p.branch.name], active: p.isActive }))
/** "+961 1 234 567" is easier to type, "+9611234567" is what is kept. */
const bare = (phone: string) => phone.replace(/[\s()-]/g, '') || null

/** The settings of this branch, and those of the whole restaurant for who may change them. */
export function settingsSource(): Source {
  let branchId = '', versions = new Map<string, number>(), now: Settings | undefined
  async function put(key: string, value: string) { await api.put('/staff/settings/{key}', { path: { key }, body: { value, version: versions.get(key) ?? 0 } }) }
  return {
    async load(w: World, signal) {
      const [me, places, restaurant] = await Promise.all([api.get('/staff/me', { signal }), readPlaces(signal), api.get('/restaurant', { signal })]), p = placeIn(places, w)
      if (!p) throw new ApiError('FORBIDDEN', 403, 'This person works in no branch')
      const all = me.permissions.includes('settings.manage'), [charges, list] = all ? await Promise.all([api.get('/staff/charges', { signal }), api.get('/staff/settings', { signal })]) : []
      const { branch: b } = p, text = (key: string) => String(list?.items.find((s) => s.key === key)?.value ?? '')
      branchId = b.id; versions = new Map(list?.items.map((s) => [s.key, s.version]))
      now = {
        ...w.settings, currency: restaurant.currency, secondCurrency: restaurant.cashCurrency ?? restaurant.currency, rate: Number(restaurant.exchangeRate?.rate ?? 0),
        taxMode: (charges ?? restaurant).pricesIncludeTax === false ? 'ADDED' : 'INCLUDED', taxPercent: (charges ?? restaurant).taxPercent ?? 0, servicePercent: charges?.servicePercent ?? 0,
        paused: b.isPaused, prepMin: b.prepMinutes, autoRejectMin: p.acceptTimeoutMin, approveFirstRound: p.approveFirstRound, codLimitMinor: p.codLimitMinor, deliveryFeeMinor: b.deliveryFeeMinor, minOrderMinor: b.minOrderMinor, deliveryKm: b.deliveryKm, latitude: b.latitude, longitude: b.longitude,
        contactPhone: b.phone, contactEmail: b.email ?? '', addressEn: b.addressLine, addressAr: b.addressLineAr ?? '', week: b.hours, special: p.exceptions,
        whishMode: 'SIMULATION', whishQrText: text('payments.whishQrText'), whishQr: !!text('payments.whishQrText'),
        ...(list ? { payTable: text('tables.payAt') === 'BEFORE' ? 'BEFORE' as const : 'END' as const, printAt: text('kitchen.printAt') === 'ORDER' ? 'ORDER' as const : 'PAYMENT' as const, loginCode: text('signIn.codeChannel') === 'PHONE' ? 'PHONE' as const : 'EMAIL' as const } : {}),
      }
      return { branches: branchesOf(places), branch: branchId, settings: now }
    },
    async change(a) {
      if (a.type !== 'settings.save' || !now) throw strange(a.type)
      const { patch: p } = a, s = { ...now, ...p }, path = { id: branchId }
      const branch: Schemas['BranchInput'] = {
        ...(p.paused === undefined ? {} : { isPaused: p.paused }), ...(p.prepMin === undefined ? {} : { prepMinutes: p.prepMin }), ...(p.autoRejectMin === undefined ? {} : { acceptTimeoutMin: p.autoRejectMin }), ...(p.approveFirstRound === undefined ? {} : { approveFirstRound: p.approveFirstRound }),
        ...(p.codLimitMinor === undefined ? {} : { codLimitMinor: p.codLimitMinor }), ...(p.deliveryFeeMinor === undefined ? {} : { deliveryFeeMinor: p.deliveryFeeMinor }), ...(p.minOrderMinor === undefined ? {} : { minOrderMinor: p.minOrderMinor }), ...(p.deliveryKm === undefined ? {} : { deliveryKm: p.deliveryKm }),
        ...(p.latitude === undefined ? {} : { latitude: p.latitude }), ...(p.longitude === undefined ? {} : { longitude: p.longitude }),
        ...(p.contactPhone === undefined ? {} : { phone: bare(p.contactPhone) }), ...(p.contactEmail === undefined ? {} : { email: p.contactEmail || null }), ...(p.addressEn === undefined ? {} : { addressLine: p.addressEn }), ...(p.addressAr === undefined ? {} : { addressLineAr: p.addressAr }),
      }
      // One after the other: when one is refused, the page reads again and what was saved stays saved.
      if (Object.keys(branch).length) await api.put('/staff/branches/{id}', { path, body: branch })
      if (p.week || p.special) await api.put('/staff/branches/{id}/hours', { path, body: { weekly: s.week ?? [], ...(p.special ? { exceptions: p.special } : {}) } })
      if (p.taxMode !== undefined || p.taxPercent !== undefined || p.servicePercent !== undefined) await api.put('/staff/charges', { body: { taxPercent: s.taxPercent, pricesIncludeTax: s.taxMode === 'INCLUDED', servicePercent: s.servicePercent } })
      if (p.rate !== undefined) await api.post('/staff/exchange-rates', { body: { fromCurrency: s.currency, toCurrency: s.secondCurrency, rate: String(s.rate) } })
      if (p.whishQr !== undefined || p.whishQrText !== undefined) await put('payments.whishQrText', s.whishQr ? s.whishQrText : '')
      if (p.payTable) await put('tables.payAt', p.payTable)
      if (p.printAt) await put('kitchen.printAt', p.printAt)
      if (p.loginCode) await put('signIn.codeChannel', p.loginCode)
    },
  }
}

export function branchesSource(): Source {
  let places: Place[] = []
  return {
    async load(w, signal) { places = await readPlaces(signal); return { branches: branchesOf(places), branch: placeIn(places, w)?.branch.id ?? w.branch } },
    async change(a) {
      if (a.type !== 'branch.save') throw strange(a.type)
      const { id, name: [name, nameAr], active } = a.branch, old = places.find((p) => p.branch.id === id)
      if (old) { await api.put('/staff/branches/{id}', { path: { id }, body: { name, nameAr, ...(active === old.isActive ? {} : { isActive: active }) } }); return }
      const made = await api.post('/staff/branches', { body: { name, nameAr } })
      setBranch(made.branch.id)
    },
  }
}
