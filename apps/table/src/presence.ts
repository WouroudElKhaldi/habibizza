'use client'
import { useEffect, useState } from 'react'

type Ping = { session: string; guest: string; name: string; on: boolean }
/** "Omar is adding…": only a passing signal between windows, so it is not part of the saved world. */
export function usePresence(session: string, guest: string, name: string, adding: boolean) {
  const [others, setOthers] = useState<Record<string, { name: string; at: number }>>({})
  useEffect(() => {
    const bus = new BroadcastChannel('habibizza-presence')
    bus.onmessage = ({ data }: MessageEvent<Ping>) => {
      if (data.session !== session || data.guest === guest) return
      setOthers(({ [data.guest]: _, ...rest }) => (data.on ? { ...rest, [data.guest]: { name: data.name, at: Date.now() } } : rest))
    }
    // A window that was closed never says goodbye.
    const sweep = setInterval(() => setOthers((o) => { const live = Object.entries(o).filter(([, v]) => Date.now() - v.at < 7000); return live.length === Object.keys(o).length ? o : Object.fromEntries(live) }), 2000)
    return () => { bus.close(); clearInterval(sweep) }
  }, [session, guest])
  useEffect(() => {
    if (!adding) return
    const bus = new BroadcastChannel('habibizza-presence')
    const ping = (on: boolean) => bus.postMessage({ session, guest, name, on } satisfies Ping)
    ping(true)
    const beat = setInterval(() => ping(true), 3000)
    return () => { clearInterval(beat); ping(false); bus.close() }
  }, [adding, session, guest, name])
  return Object.values(others).map((o) => o.name)
}
