import { useEffect, useRef } from 'react'

/** The side by side page opens a staff screen at one order: `?order=<id>`. That order is marked, and the screen stays with it. */
export const followedOrder = () => (typeof window === 'undefined' ? null : new URLSearchParams(location.search).get('order'))

/** Brings the followed card into view again whenever it moves to another place (`where`). */
export function useFollowed<E extends HTMLElement>(id: string, where: string) {
  const ref = useRef<E>(null), on = followedOrder() === id
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'center', inline: 'nearest' }) }, [on, where])
  return { ref, on }
}
