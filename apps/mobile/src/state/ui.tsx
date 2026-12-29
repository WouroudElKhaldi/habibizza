import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PizzaScene } from '@hbz/pizza'
import type { Pick } from '@hbz/fixtures'
import { haptic } from '../motion'
import { useApp } from './app'

export type Box = { x: number; y: number; size: number }
export type Flight = { id: number; scene: PizzaScene; from: Box; to: 'sheet' | 'bar' }
export type Grow = { id: number; scene: PizzaScene; from: Box; to?: Box }
type Ui = {
  orderOpen: boolean; openOrder: () => void; closeOrder: () => void; demoOpen: boolean; setDemoOpen: (v: boolean) => void
  /** The opening is playing: no tab bar yet. */
  quiet: boolean; setQuiet: (v: boolean) => void
  flight: Flight | null; landed: () => void
  /** A small pizza picture growing into the big one of the pizza page. */
  grow: Grow | null; growFrom: (scene: PizzaScene, from: Box) => void; growTo: (to: Box) => void; grown: () => void
  /** Adds to the order. The sheet opens for the first thing only; after that the pizza flies to the basket. */
  add: (pick: Pick, o?: { qty?: number; scene?: PizzaScene; from?: Box }) => void
}
const Ctx = createContext<Ui | null>(null)
export function useUi() { const v = useContext(Ctx); if (!v) throw new Error('useUi outside UiProvider'); return v }
export function UiProvider({ children }: { children: ReactNode }) {
  const { addLine, me } = useApp()
  const [orderOpen, setOrder] = useState(false), [demoOpen, setDemoOpen] = useState(false), [flight, setFlight] = useState<Flight | null>(null), [quiet, setQuiet] = useState(false)
  const empty = useRef(true); empty.current = me.basket.length === 0
  const add = useCallback<Ui['add']>((pick, o = {}) => {
    const first = empty.current
    addLine(pick, o.qty)
    haptic('success')
    if (o.scene && o.from) setFlight({ id: Date.now(), scene: o.scene, from: o.from, to: first ? 'sheet' : 'bar' })
    if (first) setOrder(true)
  }, [addLine])
  const [grow, setGrow] = useState<Grow | null>(null), grown = useCallback(() => setGrow(null), [])
  const growFrom = useCallback((scene: PizzaScene, from: Box) => setGrow({ id: Date.now(), scene, from }), []), growTo = useCallback((to: Box) => setGrow((g) => g && { ...g, to }), [])
  // Whatever happens on the way, the pizza never stays in the air.
  useEffect(() => { if (!grow) return; const id = setTimeout(grown, 1200); return () => clearTimeout(id) }, [grow, grown])
  const ui = useMemo<Ui>(() => ({ grow, growFrom, growTo, grown, orderOpen, openOrder: () => setOrder(true), closeOrder: () => setOrder(false), demoOpen, setDemoOpen, quiet, setQuiet, flight, landed: () => setFlight(null), add }), [orderOpen, demoOpen, quiet, flight, add, grow, growFrom, growTo, grown])
  return <Ctx.Provider value={ui}>{children}</Ctx.Provider>
}
