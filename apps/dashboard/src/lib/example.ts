/** The example restaurant beside the real one. Each window chooses for itself: Demo opens it, "Back to the real restaurant" leaves it. */
const KEY = 'hbz-example'
/** Only on the computer where the server runs for work. In the restaurant nobody may take an order that no kitchen sees. */
export const exampleHost = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host)
/** The pages of the example say so in their address: the start page, and every link from it, with a person to play. */
export const asksExample = (path: string, search: string) => /^\/dashboard\/demo(\/|$)/.test(path) || new URLSearchParams(search).has('as')

export const exampleAllowed = () => typeof window !== 'undefined' && exampleHost(location.hostname)
/** Asked once, when the page is loaded. Both restaurants begin with the same waiting picture, so the server and the browser draw the same. */
export function inExample(): boolean {
  if (!exampleAllowed()) return false
  try {
    if (asksExample(location.pathname, location.search)) sessionStorage.setItem(KEY, '1')
    return sessionStorage.getItem(KEY) === '1'
  } catch { return asksExample(location.pathname, location.search) }
}
export function leaveExample() { try { sessionStorage.removeItem(KEY) } catch { /* private window */ } location.assign('/dashboard') }
