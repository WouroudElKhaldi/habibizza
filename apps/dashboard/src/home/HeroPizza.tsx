'use client'
import { useEffect, useState } from 'react'
import { still, type PizzaScene } from '@hbz/pizza'
import { artUrl } from '@hbz/ui'

/** One painted pizza, shown as two halves that slide together. It never mirrors in Arabic. */
export function HeroPizza({ scene, className = 'hero-pizza' }: { scene: PizzaScene; className?: string }) {
  const key = JSON.stringify(scene), [src, setSrc] = useState<string>()
  useEffect(() => {
    let on = true
    still(JSON.parse(key) as PizzaScene, 1000, artUrl).then((u) => { if (on) setSrc(u) }, () => undefined)
    return () => { on = false }
  }, [key])
  return <span className={className} aria-hidden="true">{src && <><img key={src} src={src} alt="" draggable={false} /><img key={src + '2'} src={src} alt="" draggable={false} /></>}</span>
}
