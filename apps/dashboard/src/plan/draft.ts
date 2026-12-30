'use client'
import { useEffect, useState } from 'react'
import { newId, planProblem, spotKinds, type Floor, type PlanTable, type Spot, type SpotKind, type World } from '@/lib/api'
import { useSend, useWorld } from '@/lib/store'

/** The plan while someone works on it. Nobody else sees it before it is saved. */
export type Draft = { version: number; /** Tables that existed when the work began. */ known: string[]; floors: Floor[]; tables: PlanTable[] }
type Kept = { draft: Draft; past: Draft[]; future: Draft[]; key?: string; at: number }
const fromWorld = (w: World): Draft => ({ version: w.plan.version, known: w.tables.map((t) => t.id), floors: w.plan.floors, tables: w.tables.map(({ id, number, seats }) => ({ id, number, seats })) })
/** Work that is not saved stays while you look at another page of the dashboard, or at another branch: every branch has its own. */
const kept = new Map<string, Kept | null>()

export function useDraft() {
  const w = useWorld(), act = useSend(), { branch } = w, [state, set] = useState<Kept | null>(kept.get(branch) ?? null), [busy, setBusy] = useState(false)
  useEffect(() => { kept.set(branch, state) }, [branch, state])
  const dirty = !!state && state.past.length > 0, draft = state && (dirty || state.draft.version === w.plan.version) ? state.draft : fromWorld(w)
  useEffect(() => { if (!dirty) return; const ask = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask) }, [dirty])
  /** Changes with the same key are one step for "undo": a whole drag, or a word while it is typed. */
  const change = (fn: (d: Draft) => Draft, key?: string) => set((s) => {
    const base = s && (s.past.length || s.draft.version === w.plan.version) ? s.draft : fromWorld(w), next = fn(base), now = Date.now()
    if (next === base) return s
    const joined = !!s && !!key && s.key === key && s.past.length > 0 && (key.startsWith('drag') || now - s.at < 1000)
    return { draft: next, past: joined ? s.past : [...(s?.past ?? []), base], future: [], ...(key ? { key } : {}), at: now }
  })
  return {
    draft, dirty, busy, change, conflict: dirty && draft.version !== w.plan.version, problem: planProblem(draft.floors, draft.tables),
    canUndo: dirty, canRedo: !!state?.future.length,
    undo: () => set((s) => { const back = s?.past.at(-1); return s && back ? { draft: back, past: s.past.slice(0, -1), future: [s.draft, ...s.future], at: 0 } : s }),
    redo: () => set((s) => { const [next, ...rest] = s?.future ?? []; return s && next ? { draft: next, past: [...s.past, s.draft], future: rest, at: 0 } : s }),
    drop: () => set(null),
    /** Someone else saved first. My plan goes on, and tables they added come along. */
    keepMine: () => set((s) => s && { ...s, draft: { ...s.draft, version: w.plan.version, known: w.tables.map((t) => t.id), tables: [...s.draft.tables, ...fromWorld(w).tables.filter((t) => !s.draft.known.includes(t.id) && !s.draft.tables.some((x) => x.id === t.id))] }, past: [fromWorld(w)], future: [] }),
    save: async () => { setBusy(true); const ok = await act({ type: 'plan.save', version: draft.version, floors: draft.floors, tables: draft.tables }, ['The plan is live. Waiters and guests see it now.', 'المخطط منشور. يراه النُدُل والضيوف الآن.']); setBusy(false); if (ok) set(null) },
  }
}
export type Plan = ReturnType<typeof useDraft>

export const editFloor = (id: string, fn: (f: Floor) => Floor) => (d: Draft): Draft => ({ ...d, floors: d.floors.map((f) => (f.id === id ? fn(f) : f)) })
export const editSpots = (floorId: string, next: Spot[]) => editFloor(floorId, (f) => ({ ...f, spots: f.spots.map((s) => next.find((n) => n.id === s.id) ?? s) }))
export const nextNumber = (tables: PlanTable[]) => String(Math.max(0, ...tables.map((t) => (/^\d+$/.test(t.number.trim()) ? Number(t.number) : 0))) + 1)

export type Preset = { kind: SpotKind; w?: number; h?: number; round?: boolean; seats?: number }
export const tablePresets: Required<Preset>[] = [{ kind: 'TABLE', w: 80, h: 80, round: true, seats: 2 }, { kind: 'TABLE', w: 110, h: 110, round: false, seats: 4 }, { kind: 'TABLE', w: 190, h: 95, round: false, seats: 6 }, { kind: 'TABLE', w: 260, h: 110, round: false, seats: 8 }, { kind: 'TABLE', w: 170, h: 170, round: true, seats: 10 }]
export function makeSpot(p: Preset, x: number, y: number): Spot {
  const k = spotKinds[p.kind], w = p.w ?? k.w, h = p.h ?? k.h
  return { id: newId(), kind: p.kind, x: x - w / 2, y: y - h / 2, w, h, turn: 0, ...((p.round ?? k.round) ? { round: true } : {}), ...(k.staffOnly ? { staffOnly: true } : {}), ...(p.kind === 'TABLE' ? { tableId: newId() } : {}) }
}
/** Areas lie under everything else. */
export const putSpots = (floorId: string, spots: Spot[], tables: PlanTable[] = []) => (d: Draft): Draft => ({ ...editFloor(floorId, (f) => ({ ...f, spots: [...spots.filter((s) => s.kind === 'ZONE'), ...f.spots, ...spots.filter((s) => s.kind !== 'ZONE')] }))(d), tables: [...d.tables, ...tables] })
/** Copies with new ids; a copied table is a new table with the next free number. */
export function copies(spots: Spot[], all: PlanTable[]): { spots: Spot[]; tables: PlanTable[] } {
  const tables: PlanTable[] = []
  return { spots: spots.map((s) => { const old = all.find((t) => t.id === s.tableId); if (!old) return { ...s, id: newId() }; const t = { id: newId(), number: nextNumber([...all, ...tables]), seats: old.seats }; tables.push(t); return { ...s, id: newId(), tableId: t.id } }), tables }
}
