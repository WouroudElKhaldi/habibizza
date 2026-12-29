'use client'
import { useEffect, useState } from 'react'
import { still } from '@hbz/pizza'
import { artUrl } from '@hbz/ui'
import { halalFor, lineAvailable, sceneOf, visibleProducts, type Product, type World } from '@/lib/api'
import { usePick } from '@/lib/store'
import { plainPick } from '@/orders/PickSheet'
import { cx } from '@/ui'
import { vars } from './motion'

export const dish = (p: Product) => `/app/pizza?id=${encodeURIComponent(p.id)}`

/** Up to eight different pizzas for one round: first Beirut (the right side, from the top down), then Naples (the left side, from the bottom up). */
export function sliceRound(w: World) {
  const can = visibleProducts(w).filter((p) => p.kind === 'PIZZA' && !p.base.split && halalFor(p).status === 'HALAL' && !lineAvailable(w, plainPick(p)).length)
  const beirut = can.filter((p) => p.category === 'lebanese'), naples = can.filter((p) => p.category !== 'lebanese'), each = Math.min(4, beirut.length, naples.length)
  return { beirut: beirut.slice(0, each), naples: naples.slice(0, each), all: [...beirut.slice(0, each), ...naples.slice(0, each)] }
}

/**
 * One round pizza, every slice from another one. A slice moves along its own line, out of the middle: `--out` in the styles says how far.
 * With `onPick` each slice is a link to its pizza; the mouse, the keyboard or a first tap pulls it out.
 */
export function Slices({ pizzas, on, onPick, className }: { pizzas: Product[]; on?: (p: Product) => boolean; onPick?: (p: Product) => void; className?: string }) {
  const say = usePick(), n = pizzas.length, [src, setSrc] = useState<Record<string, string>>({}), key = JSON.stringify(pizzas.map((p) => [p.id, sceneOf(p)]))
  useEffect(() => {
    let live = true
    // One after the other, so the page never waits for eight pictures at once.
    void (async () => { for (const [id, scene] of JSON.parse(key) as [string, ReturnType<typeof sceneOf>][]) { const url = await still(scene, 720, artUrl).catch(() => undefined); if (!live) return; if (url) setSrc((s) => ({ ...s, [id]: url })) } })()
    return () => { live = false }
  }, [key])
  if (n < 4) return null
  const ready = pizzas.every((p) => src[p.id]), at = (deg: number, r: number) => `${(50 + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}% ${(50 - r * Math.cos((deg * Math.PI) / 180)).toFixed(2)}%`
  return (
    <span className={cx('slices', ready && 'is-ready', className)} dir="ltr" aria-hidden={onPick ? undefined : true}>
      {pizzas.map((p, i) => {
        const wide = 360 / n, from = i * wide, mid = from + wide / 2, turn = (mid * Math.PI) / 180
        const props = { className: cx('slice', on?.(p) && 'is-on'), style: vars({ '--n': i, '--sx': Math.sin(turn).toFixed(4), '--sy': (-Math.cos(turn)).toFixed(4), '--side': mid < 180 ? 1 : -1 }) }
        const art = <span className="slice-cut" style={{ clipPath: `polygon(50% 50%, ${at(from - 0.15, 72)}, ${at(mid, 72)}, ${at(from + wide + 0.15, 72)})` }}>{src[p.id] && <img src={src[p.id]} alt="" draggable={false} />}</span>
        return onPick
          ? <a key={p.id} {...props} href={dish(p)} aria-label={say(p.name)} draggable={false} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onPick(p) }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onPick(p) }}
              onClick={(e) => { if ((e.nativeEvent as unknown as PointerEvent).pointerType === 'touch' && !on?.(p)) { e.preventDefault(); onPick(p) } }}>{art}</a>
          : <span key={p.id} {...props}>{art}</span>
      })}
    </span>
  )
}
