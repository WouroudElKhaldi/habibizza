import { createClient } from '@hbz/contracts/src/client'
import { worldFromServer, type ServerFacts, type World } from './api'
import { inExample } from './example'

/** The address of the server, ending with /v1. Without it every page shows the pretend restaurant. */
const base = process.env.NEXT_PUBLIC_API_URL
export const hasServer = !!base
/** The same, unless this window plays the example restaurant. */
export const fromServer = hasServer && !inExample()

/** What the public website shows, read from the server and read again every minute. The staff pages do not use it yet. */
type Facts = Omit<ServerFacts, 'menu'>
export type SiteState = { world: World | null; /** The last try got no answer. An older answer stays on the page. */ failed: boolean }
let facts: Facts | undefined, state: SiteState = { world: null, failed: false }, timer: ReturnType<typeof setInterval> | undefined, turn = 0, reading = 0
const menus = new Map<string, ServerFacts['menu']>(), listeners = new Set<() => void>()
const api = base && fromServer ? createClient({ base }) : undefined
let views = new Map<string, World>(), wanted: () => string | null = () => null

const openId = (f: Facts) => { const id = wanted(); return (f.branches.find((b) => b.id === id) ?? f.branches[0])?.id }
function show(failed: boolean) {
  const id = facts && openId(facts), menu = id ? menus.get(id) : undefined
  // While the menu of a newly chosen branch is on its way, the page keeps what it has.
  if (facts && id && menu) { const all = { ...facts, menu }; views = new Map(facts.branches.map((b) => [b.id, worldFromServer(all, b.id)])); state = { world: views.get(id) ?? null, failed } }
  else state = { ...state, failed }
  listeners.forEach((f) => f())
}
async function read() {
  if (!api) return
  const mine = ++turn
  reading++
  try {
    const [restaurant, theme, home, { items }] = await Promise.all([api.get('/restaurant'), api.get('/theme'), api.get('/home'), api.get('/branches')])
    const next = { restaurant, theme, home, branches: items }, id = openId(next)
    const menu = id ? await api.get('/menu', { query: { branchId: id } }) : undefined
    if (mine !== turn) return // A newer question is under way.
    facts = next
    if (id && menu) menus.set(id, menu)
    show(!id)
  } catch (e) { console.error('The website could not read from the server', e); if (mine === turn) show(true) } finally { reading-- }
}
export const readAgain = () => void read()
export const siteState = () => state
/** The website of one branch, for the list of branches. Its menu is the one on the page. */
export const siteOf = (id: string) => views.get(id)
/** `branch`: which branch the visitor chose. */
export function watchSite(cb: () => void, branch: () => string | null, hearBranch: (cb: () => void) => () => void) {
  wanted = branch
  listeners.add(cb)
  const again = () => { if (document.visibilityState === 'visible' && !reading) void read() }
  if (listeners.size === 1) {
    void read()
    // Every minute, and every five seconds as long as there is nothing to show.
    let ticks = 0
    timer = setInterval(() => { if (++ticks % 12 === 0 || (!state.world && state.failed)) again() }, 5_000)
    document.addEventListener('visibilitychange', again)
  }
  const off = hearBranch(() => { show(state.failed); void read() })
  return () => { off(); listeners.delete(cb); if (!listeners.size) clearInterval(timer); document.removeEventListener('visibilitychange', again) }
}
