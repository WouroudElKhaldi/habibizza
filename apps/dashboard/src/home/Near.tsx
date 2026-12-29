'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Paints what is inside only when it is almost on screen, so the big pizza at the top is ready first. */
export function Near({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null), [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const seen = new IntersectionObserver((all) => { if (all.some((x) => x.isIntersecting)) { setNear(true); seen.disconnect() } }, { rootMargin: '40% 0px' })
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return near ? children : <span ref={ref} className="pizza home-later" aria-hidden="true" />
}
