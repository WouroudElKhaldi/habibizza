import { act, newId, seedWorld, type Action, type ErrorCode, type Line, type Pick, type Session, type Staff, type World } from '@hbz/fixtures'
import { emptyWorld } from '../../packages/fixtures/src/seed'

/** A fixed evening: no test looks at the real clock. */
export const NOW = Date.UTC(2026, 5, 12, 18, 0, 0)
let seeded: World | undefined
/** The demo evening. Actions never change a world in place, so one copy serves every test. */
export const evening = () => (seeded ??= seedWorld(NOW))
export const blank = (): World => emptyWorld()

export function must<X>(v: X | undefined | null, what = 'value'): X {
  if (v === undefined || v === null) throw new Error('Missing ' + what)
  return v
}
/** Runs actions that have to work. */
export function run(w: World, ...actions: (Action | ((w: World) => Action))[]): World {
  return actions.reduce((x, a) => {
    const action = typeof a === 'function' ? a(x) : a, r = act(x, action, NOW)
    if (!r.result.ok) throw new Error(`${action.type} was refused: ${r.result.code}`)
    return r.world
  }, w)
}
/** The refusal code, or 'ACCEPTED'. A refusal must leave the world exactly as it was. */
export function refusal(w: World, a: Action, now = NOW): ErrorCode | 'ACCEPTED' {
  const before = JSON.stringify(w), r = act(w, a, now)
  if (r.result.ok) return 'ACCEPTED'
  if (r.world !== w || JSON.stringify(w) !== before) throw new Error(`${a.type} was refused but changed something`)
  return r.result.code
}
export const productId = (w: World, slug: string) => must(w.products.find((p) => p.slug === slug), slug).id
export function line(w: World, slug: string, o: Partial<Pick> & { qty?: number; guestId?: string } = {}): Line {
  const p = must(w.products.find((x) => x.slug === slug), slug), { qty = 1, guestId, ...pick } = o
  return { id: newId(), qty, pick: { productId: p.id, size: p.variants.length === 1 ? 'ONE' : 'M', choices: [], removed: [], ...pick }, ...(guestId ? { guestId } : {}) }
}
export const roleOf = (w: World, key: string) => must(w.roles.find((r) => r.key === key), key)
export const staffWith = (w: World, key: string): Staff => must(w.staff.find((s) => s.status === 'ACTIVE' && s.roleIds.includes(roleOf(w, key).id)), key)

/** An open table with guests g0, g1, … and no orders. */
export function table(w: World, guests: number, token = 'habibi-1') {
  let x = w
  const session = (y: World): Session => must(y.sessions[must(y.tables.find((t) => t.token === token)?.sessionId, 'session')])
  for (let i = 0; i < guests; i++) x = run(x, { type: 'table.join', token, guestId: 'g' + i, name: 'Guest ' + i, ...(i ? { code: session(x).code } : {}) })
  return { world: x, id: session(x).id, session }
}
/** The same table after a confirmed round with these dishes. */
export function served(w: World, guests: number, lines: Line[]) {
  const t = table(w, guests)
  let x = t.world
  for (const l of lines) x = run(x, { type: 'basket.add', sessionId: t.id, line: l })
  x = run(x, (y) => ({ type: 'round.send', sessionId: t.id, guestId: 'g0', basketVersion: t.session(y).basketVersion }), { type: 'party.approve', by: staffWith(x, 'owner').id, sessionId: t.id })
  return { ...t, world: x }
}
/** A small menu without its option lists: random tests copy the world thousands of times. */
export function light(patch: Partial<World['settings']> = {}): World {
  const w = blank()
  return { ...w, products: w.products.filter((p) => ['margherita', 'diavola', 'fattoush', 'ayran'].includes(p.slug)).map((p) => ({ ...p, groups: [] })), settings: { ...w.settings, ...patch } }
}
