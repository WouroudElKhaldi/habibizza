import seedRoles from '../../../docs/07-database/seed-roles.json' with { type: 'json' }
import { tokens } from '@hbz/tokens'
import { examplePlan } from './floor'
import { seedProducts, uid } from './menu'
import type { Look, Role, ScreenKey, Staff, World } from './types'

const roles: Role[] = seedRoles.roles.map((r) => ({ id: uid('role:' + r.key), key: r.key, name: r.name, home: r.homeScreen as ScreenKey, permissions: r.permissions, system: true }))
export const person = (key: string, name: string, title: string, role: string, onShift = true): Staff => ({ id: uid('staff:' + key), name, email: `${key}@example.com`, title, status: 'ACTIVE', roleIds: [uid('role:' + role)], overrides: [], onShift })
/** The people on the floor work in one branch; the owner and the manager in all of them. */
const here = (s: Staff): Staff => ({ ...s, branches: ['beirut'] })
export const people = {
  owner: person('nour', 'Nour Haddad', 'Owner', 'owner'), manager: person('samir', 'Samir Khoury', 'Manager', 'manager'), cashier: here(person('maya', 'Maya Fares', 'Cashier', 'cashier')),
  waiter: here(person('rami', 'Rami Saad', 'Waiter', 'waiter')), chef: here(person('hadi', 'Hadi Mansour', 'Chef', 'chef')), desk: here(person('dana', 'Dana Aoun', 'Order desk', 'order-desk')),
  rider: here(person('ali', 'Ali Hammoud', 'Rider', 'rider')), rider2: here(person('jad', 'Jad Nassar', 'Rider', 'rider')), marketing: person('tala', 'Tala Rizk', 'Marketing', 'marketing', false),
}
const c = tokens.color
export const builtInLook: Look = {
  tokens: { brand: c.brand, tomato: c.tomato, ember: c.ember, bg: c.bg, surface: c.surface }, corners: 'round',
  sections: [
    { type: 'reorder', on: true, title: ['Your usual', 'طلبك المعتاد'] }, { type: 'hero', on: true, title: ['Pizza of the moment', 'بيتزا اللحظة'] }, { type: 'categories', on: true, title: ['Browse', 'تصفح'] }, { type: 'best', on: true, title: ['People love these', 'الأكثر طلبًا'] },
    { type: 'banner', on: true, title: ['10% off over $40', 'خصم 10% فوق 40$'] }, { type: 'collection', on: true, title: ['Straight from the saj', 'من الصاج مباشرة'] }, { type: 'builder', on: true, title: ['Build your own', 'اصنع بيتزاك'] },
  ],
}

/** Raise it when the shape of World changes: older saved data is then replaced. */
export const SCHEMA = 9
export function emptyWorld(): World {
  return {
    schema: SCHEMA, branch: 'beirut', branches: [{ id: 'beirut', name: ['Beirut', 'بيروت'], active: true }], parts: {}, seq: 1041, products: structuredCopy(seedProducts), hidden: [], soldOut: [], soldOutProducts: [],
    settings: {
      currency: 'USD', secondCurrency: 'LBP', rate: 89500, taxMode: 'INCLUDED', taxPercent: 11, servicePercent: 0, autoRejectMin: 10, approveFirstRound: true, codLimitMinor: 10000,
      deliveryFeeMinor: 200, minOrderMinor: 800, prepMin: 20, latitude: 33.8975, longitude: 35.523, deliveryKm: 6, // An example spot in Beirut, not a real restaurant.
      whishMode: 'SIMULATION', whishQr: true, whishQrText: 'HABIBIZZA-DEMO-QR-NOT-REAL', payTable: 'END', printAt: 'PAYMENT', loginCode: 'EMAIL', openHour: 0, closeHour: 24, paused: false,
      contactPhone: '+961 81 877 217', contactEmail: 'wouroudelkhaldi@gmail.com', addressEn: 'Example street, Beirut', addressAr: 'شارع المثال، بيروت', // Phone and email are the owner's. The address is still an example.
    },
    demo: { screen: 'normal', payment: 'paid', kitchen: 'AUTO', speed: 5, late: false, rejectNext: false },
    tables: Array.from({ length: 12 }, (_, i) => ({ id: uid('table:' + (i + 1)), number: String(i + 1), seats: [2, 4, 4, 2, 6, 4, 4, 8, 4, 4, 2, 6][i] ?? 4, token: `habibi-${i + 1}` })), plan: examplePlan(),
    sessions: {}, orders: [], calls: [], roles: structuredCopy(roles), staff: structuredCopy(Object.values(people)), drawers: [], payments: [], refunds: [], audit: [],
    promos: [
      { id: uid('promo:auto'), name: '10% off orders over $40', type: 'PERCENTAGE', value: 10, minSubtotalMinor: 4000, active: true, used: 118 },
      { id: uid('promo:habibi'), name: 'Welcome, habibi', type: 'FIXED_AMOUNT', value: 300, code: 'HABIBI', minSubtotalMinor: 1500, active: true, used: 41, limit: 500 },
      { id: uid('promo:free'), name: 'Free delivery weekend', type: 'FREE_DELIVERY', value: 0, code: 'WASSEL', minSubtotalMinor: 2000, active: true, used: 27 },
    ],
    look: { draft: structuredCopy(builtInLook), live: structuredCopy(builtInLook), past: [] },
  }
}
export function structuredCopy<T>(v: T): T { return JSON.parse(JSON.stringify(v)) as T }
