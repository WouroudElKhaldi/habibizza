import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { browserStorage, createStore, newId, people, uid, type Action, type Address, type Fulfilment, type Line, type Method, type Order, type Pick, type Result, type Storage, type Store, type World } from '@hbz/fixtures'
import { translator, type Lang, type T } from '@hbz/shared'
import type { ThemeChoice } from '@hbz/tokens'
import { setHaptics } from '../motion'

/** What belongs to this phone and its owner. The restaurant itself lives in World. */
export type Me = {
  signedIn: boolean; contact: { name: string; phone: string; email: string }
  basket: Line[]; fulfilment: 'DELIVERY' | 'PICKUP'; addresses: Address[]; addressId: string
  method: Method; tipMinor: number; code: string; scheduledFor?: number
  favourites: string[]; recent: string[]; searches: string[]; orders: string[]
  lang: Lang; theme: ThemeChoice; haptics: boolean; bigText: boolean; notify: { orders: true; offers: boolean }; splashOn: string; halalOnly: boolean
}
const address = (key: string, label: string, line1: string, area: string, inZone: boolean, latitude: number, longitude: number, instructions?: string): Address => ({ id: uid('my-address:' + key), label, line1, area, city: 'Beirut', inZone, latitude, longitude, ...(instructions ? { instructions } : {}) })
const freshMe = (w: World): Me => ({
  signedIn: true, contact: { name: 'Yara', phone: '+961 70 000 001', email: 'yara@example.com' },
  basket: [], fulfilment: 'DELIVERY', addresses: [address('home', 'Home', 'Cedar Building, 4th floor', 'Mar Mikhael', true, 33.8987, 35.5268, 'Leave it at the door'), address('work', 'Work', 'Sage Offices, 2nd floor', 'Hamra', true, 33.8969, 35.4812), address('far', 'Grandma', 'The house with the fig tree', 'Batroun', false, 34.2561, 35.6602)],
  addressId: uid('my-address:home'), method: 'WHISH', tipMinor: 0, code: '', favourites: [uid('product:shish-taouk-toum'), uid('product:cocktail-manoushe')], recent: [], searches: [],
  orders: w.orders.filter((o) => o.contact.name === 'Yara' && o.status === 'DELIVERED').slice(0, 4).map((o) => o.id),
  lang: 'en', theme: 'system', haptics: true, bigText: false, notify: { orders: true, offers: false }, splashOn: '', halalOnly: false,
})
export const newcomer: Partial<Me> = { signedIn: false, contact: { name: '', phone: '', email: '' }, addresses: [], addressId: '', orders: [], favourites: [], recent: [], basket: [], searches: [] }

const WORLD = 'habibizza-demo', ME = 'habibizza-me-4'
function phoneStorage(first: string | null): Storage {
  let v = first
  return { read: () => v, write: (s) => { v = s; void AsyncStorage.setItem(WORLD, s) }, changed: () => () => {} }
}

type App = {
  world: World; me: Me; t: T; lang: Lang; rtl: boolean
  dispatch: (a: Action) => Result; setMe: (p: Partial<Me> | ((m: Me) => Partial<Me>)) => void
  myOrders: Order[]; address?: Address
  addLine: (pick: Pick, qty?: number, note?: string) => void; setQty: (id: string, qty: number) => void; reorder: (o: Order) => void
  /** Demo only: everything as on the first day. */
  startAgain: () => void
  snack: Snack | null; say: (text: string, undo?: () => void) => void; hush: () => void
}
export type Snack = { id: number; text: string; undo?: () => void }
const Ctx = createContext<App | null>(null)
export function useApp(): App {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside AppProvider')
  return v
}
const same = (a: Line, b: Line) => JSON.stringify([a.pick, a.note ?? '']) === JSON.stringify([b.pick, b.note ?? ''])

export function AppProvider({ children, waiting }: { children: ReactNode; waiting: ReactNode }) {
  const [boot, setBoot] = useState<{ store: Store; me: Me } | null>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      const [w, m] = await Promise.all([Platform.OS === 'web' ? null : AsyncStorage.getItem(WORLD), AsyncStorage.getItem(ME)])
      const store = createStore(Platform.OS === 'web' ? browserStorage() : phoneStorage(w))
      let me = freshMe(store.get())
      try { if (m) me = { ...me, ...(JSON.parse(m) as Partial<Me>) } } catch { /* unreadable: start fresh */ }
      if (alive) setBoot({ store, me })
    })()
    return () => { alive = false }
  }, [])
  return boot ? <Live store={boot.store} first={boot.me}>{children}</Live> : waiting
}

function Live({ store, first, children }: { store: Store; first: Me; children: ReactNode }) {
  const world = useSyncExternalStore(store.subscribe, store.get, store.get)
  const [me, set] = useState(first)
  const [snack, setSnack] = useState<Snack | null>(null)
  const latest = useRef(me)
  latest.current = me
  const setMe = useCallback<App['setMe']>((p) => set((m) => ({ ...m, ...(typeof p === 'function' ? p(m) : p) })), [])
  useEffect(() => { void AsyncStorage.setItem(ME, JSON.stringify(me)); setHaptics(me.haptics) }, [me])

  // The automatic kitchen only runs while one of my orders is being made.
  const busy = world.demo.kitchen === 'AUTO' && world.orders.some((o) => o.auto && !['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(o.status))
  useEffect(() => { if (!busy) return; const id = setInterval(() => store.dispatch({ type: 'demo.tick' }), 400); return () => clearInterval(id) }, [busy, store])
  useEffect(() => { if (!snack) return; const id = setTimeout(() => setSnack(null), snack.undo ? 5000 : 4000); return () => clearTimeout(id) }, [snack])

  const say = useCallback((text: string, undo?: () => void) => setSnack({ id: Date.now(), text, ...(undo ? { undo } : {}) }), [])
  const app = useMemo<App>(() => {
    const t = translator(me.lang)
    return {
      world, me, t, lang: me.lang, rtl: me.lang === 'ar', dispatch: store.dispatch, setMe, snack, say, hush: () => setSnack(null),
      myOrders: world.orders.filter((o) => me.orders.includes(o.id)), address: me.addresses.find((a) => a.id === me.addressId),
      addLine: (pick, qty = 1, note) => setMe((m) => {
        const line: Line = { id: newId(), pick, qty, ...(note ? { note } : {}) }
        const twin = m.basket.find((l) => same(l, line)) // BR-20
        return { basket: twin ? m.basket.map((l) => (l === twin ? { ...l, qty: Math.min(20, l.qty + qty) } : l)) : [...m.basket, line] }
      }),
      startAgain: () => { store.dispatch({ type: 'demo.reset' }); setMe({ ...freshMe(store.get()), lang: me.lang, theme: me.theme, splashOn: me.splashOn }) },
      setQty: (id, qty) => {
        const before = latest.current.basket, gone = before.find((l) => l.id === id)
        setMe({ basket: qty > 0 ? before.map((l) => (l.id === id ? { ...l, qty: Math.min(20, qty) } : l)) : before.filter((l) => l.id !== id) })
        if (qty <= 0 && gone) say(t('Removed from your order', 'أُزيل من طلبك'), () => setMe({ basket: before }))
      },
      reorder: (o) => setMe((m) => ({ basket: [...m.basket, ...o.lines.map((l): Line => ({ id: newId(), pick: l.pick, qty: l.qty, ...(l.note ? { note: l.note } : {}) }))] })),
    }
  }, [world, me, snack, store, setMe, say])
  return <Ctx.Provider value={app}>{children}</Ctx.Provider>
}
export const riderName = (w: World, id?: string) => w.staff.find((s) => s.id === id)?.name ?? people.rider.name
export type { Fulfilment }
