import { branchOfToken, viewOf, type Table, type World } from '@hbz/fixtures'

export type At = { branch: string; table: Table }
/** What a camera read or a person typed: the address on the sign, the code alone, or the number of a table in the restaurant on the screen. Anything else is not ours. */
export function tableOf(all: World, text: string, here: string): At | undefined {
  const raw = text.trim(), last = /\/t\/([^/?#]+)\/?(?:[?#].*)?$/.exec(raw)?.[1]
  let token = last ?? raw
  try { token = decodeURIComponent(token) } catch { /* a broken address: compare it as it is */ }
  const branch = branchOfToken(all, token), table = branch === undefined ? undefined : viewOf(all, branch).tables.find((x) => x.token === token)
  if (branch !== undefined && table) return { branch, table }
  if (last !== undefined || !raw) return undefined
  const own = viewOf(all, here).tables.find((x) => x.number.trim().toLowerCase() === raw.toLowerCase())
  return own && { branch: here, table: own }
}
/** The table where this guest sits and has not left yet. */
export function seatOf(all: World, sessionId: string, guestId: string): At | undefined {
  for (const b of all.branches) {
    const w = viewOf(all, b.id), s = w.sessions[sessionId]
    if (!s) continue
    const table = w.tables.find((x) => x.id === s.tableId)
    return s.status === 'OPEN' && table && s.guests.some((g) => g.id === guestId) ? { branch: b.id, table } : undefined
  }
}
