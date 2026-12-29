'use client'
import { useEffect, type RefObject } from 'react'

/**
 * Parts below the screen arrive once, when you scroll to them. Nothing that is already visible is hidden first,
 * and without JavaScript, or when the device asks for less motion, everything simply stands there.
 */
export function useRise(root: RefObject<HTMLElement | null>, parts: string) {
  useEffect(() => {
    if (!root.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const below = [...root.current.querySelectorAll<HTMLElement>(parts)].filter((el) => el.getBoundingClientRect().top > innerHeight)
    const seen = new IntersectionObserver((all) => {
      all.filter((x) => x.isIntersecting || x.boundingClientRect.top < 0).forEach((x, i) => {
        const el = x.target as HTMLElement
        el.style.setProperty('--nth', String(Math.min(i, 5))); el.dataset.rise = 'in'; seen.unobserve(el)
      })
    }, { rootMargin: '0px 0px -8% 0px' })
    for (const el of below) { el.dataset.rise = 'wait'; seen.observe(el) }
    return () => { seen.disconnect(); for (const el of below) delete el.dataset.rise }
  }, [root, parts])
}
