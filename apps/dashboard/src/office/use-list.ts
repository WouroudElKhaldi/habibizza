import { useCallback, useEffect, useRef, useState } from 'react'
import type { Text } from '@/lib/api'
import { refusal } from '@/lib/connect'

const EVERY = 60_000
type Part<T> = { items: T[]; nextCursor?: string | null }
/** A long list of the server, part by part. It is read again every minute, because others work on it too. `about`: another value is another list. */
export function useList<T>(ask: (cursor: string | undefined, signal: AbortSignal) => Promise<Part<T>>, about = '') {
  const [got, setGot] = useState<{ about: string; items: T[]; more: boolean }>(), [failed, setFailed] = useState<Text>(), pages = useRef(1), turn = useRef(0), now = useRef(ask)
  useEffect(() => { now.current = ask })
  const read = useCallback(async (signal = new AbortController().signal) => {
    const mine = ++turn.current, items: T[] = []
    try {
      let cursor: string | undefined
      for (let i = 0; i < pages.current; i++) { const r = await now.current(cursor, signal); items.push(...r.items); cursor = r.nextCursor ?? undefined; if (!cursor) break }
      if (mine === turn.current) { setGot({ about, items, more: !!cursor }); setFailed(undefined) }
    } catch (e) { if (!signal.aborted && mine === turn.current) setFailed(refusal(e)) }
  }, [about])
  useEffect(() => {
    const off = new AbortController(), timer = setInterval(() => { if (document.visibilityState === 'visible') void read(off.signal) }, EVERY)
    pages.current = 1
    queueMicrotask(() => { if (!off.signal.aborted) void read(off.signal) })
    return () => { off.abort(); clearInterval(timer) }
  }, [read])
  const mine = got?.about === about ? got : undefined
  return { items: mine?.items, failed, again: () => read(), more: mine?.more ? () => { pages.current++; return read() } : undefined }
}
