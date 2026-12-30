/** A tablet that belongs to the restaurant. A manager pairs it once; after that a name and six digits are enough on it. */
const TOKEN = 'hbz-tablet', SEEN = 'hbz-tablet-seen'
export const IDLE = 5 * 60_000
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, v: string | null) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v) } catch { /* private window: it can not be a tablet of the restaurant */ } }

export const tabletToken = () => read(TOKEN)
export const setTablet = (token: string | null) => write(TOKEN, token)
export const tokenIn = (hash: string) => /^#tablet=([\w-]{40,60})$/.exec(hash)?.[1]
export const tabletLink = (origin: string, token: string) => `${origin}/dashboard#tablet=${token}`
// From the QR code of the manager. Out of the address bar at once, before anybody can copy it.
if (typeof window !== 'undefined') { const token = tokenIn(location.hash); if (token) { setTablet(token); history.replaceState(null, '', location.pathname) } }

/** When the person who came in with a PIN last touched the screen. Nothing: signed in with a password, or nobody is. */
export const lastTouch = () => { const v = read(SEEN); return v === null ? undefined : Number(v) }
export const setTouch = (at: number | null) => write(SEEN, at === null ? null : String(at))
/** The kitchen has full hands and stays open. */
export const mustLock = (seen: number | undefined, now: number, kitchen: boolean) => seen !== undefined && !kitchen && now - seen > IDLE
