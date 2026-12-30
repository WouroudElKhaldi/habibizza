'use client'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fromWorld, MAP, tileList, tilesFor, toWorld, worldLength, type Point } from '@/lib/api'
import { cx } from '@/lib/format'
import { useT } from '@/lib/store'
import { middleAfter, ringAround, tidy, viewOf } from '@/office/areas'
import { Icon } from './icons'
import { IconButton } from './index'

export type Shape = { key: string; corners: Point[]; wrong?: boolean }
const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** A street map with areas on it. The corners of the chosen one can be pulled, or moved with the arrow keys. */
export function AreaMap({ shop, km, shapes, picked, corner, onPick, onCorner, onChange, label }: {
  shop: Point; /** The circle that counts while nothing is drawn. */ km: number; shapes: Shape[]; picked: string | undefined; corner: number | undefined; onPick: (key: string) => void; onCorner: (i: number | undefined) => void; onChange: (corners: Point[]) => void; label: string
}) {
  const t = useT(), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [view, setView] = useState<{ of: string; x: number; y: number; zoom: number }>(), [lost, setLost] = useState(false)
  const grab = useRef<{ x: number; y: number; wx: number; wy: number; far: boolean } | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const seen = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  const { w, h } = size, of = `${w > 0} ${shapes.map((s) => s.key).join()}`
  // A new area may lie outside of what was on the screen. While a corner is pulled the map stays where it is.
  if (w > 0 && view?.of !== of) setView({ of, ...viewOf([shop, ...(shapes.length ? shapes.flatMap((s) => s.corners) : ringAround(shop, km))], w * 0.85, h * 0.85, MAP.tile, MAP.minZoom, MAP.maxZoom) })
  const c = view ?? { ...toWorld(shop), zoom: 12 }, px = MAP.tile * 2 ** c.zoom, move = (x: number, y: number) => setView((v) => v && { ...v, x, y }), zoomBy = (d: number) => setView((v) => v && { ...v, zoom: Math.max(MAP.minZoom, Math.min(MAP.maxZoom, v.zoom + d)) })
  const on = (p: Point) => { const q = toWorld(p); return { x: (q.x - c.x) * px + w / 2, y: (q.y - c.y) * px + h / 2 } }, off = (x: number, y: number) => tidy(fromWorld(c.x + (x - w / 2) / px, c.y + (y - h / 2) / px))
  const at = ({ x, y }: { x: number; y: number }) => `translate(${x}px, ${y}px)`, home = on(shop), edge = worldLength(shop, km) * px * 2
  const chosen = shapes.find((s) => s.key === picked), corners = chosen?.corners ?? []

  const down = (e: PointerEvent) => { if (!e.button) grab.current = { x: e.clientX, y: e.clientY, wx: c.x, wy: c.y, far: false } }
  const pull = (e: PointerEvent) => {
    const g = grab.current
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    // Held only once it moves, so that a tap still reaches the area below.
    if (!g.far && Math.hypot(dx, dy) > 5) { g.far = true; box.current?.setPointerCapture(e.pointerId) }
    if (g.far) move(g.wx - dx / px, g.wy - dy / px)
  }
  const free = () => { grab.current = null }
  const key = (e: KeyboardEvent) => { const by = arrows[e.key]; if (by) { e.preventDefault(); move(c.x + (by[0] * 48) / px, c.y + (by[1] * 48) / px) } else if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1) }

  const put = (i: number, p: Point) => onChange(corners.map((q, k) => (k === i ? p : q)))
  const drag = (i: number) => (e: PointerEvent) => { const r = box.current?.getBoundingClientRect(); if (r && e.currentTarget.hasPointerCapture(e.pointerId)) put(i, off(e.clientX - r.x, e.clientY - r.y)) }
  const nudge = (i: number) => (e: KeyboardEvent) => {
    e.stopPropagation()
    const by = arrows[e.key], p = corners[i]
    if (by && p) { e.preventDefault(); const q = on(p); put(i, off(q.x + by[0] * 8, q.y + by[1] * 8)) } else if (e.key === 'Delete' && corners.length > 3) { onChange(corners.filter((_, k) => k !== i)); onCorner(undefined); box.current?.focus() }
  }
  return (
    <div className="map is-pick area-map">
      <div ref={box} className="map-view" role="application" tabIndex={0} aria-label={`${label}. ${t('Move the map with the arrow keys.', 'حرّك الخريطة بأسهم لوحة المفاتيح.')}`} onPointerDown={down} onPointerMove={pull} onPointerUp={free} onPointerCancel={free} onKeyDown={key}>
        {w > 0 && <>
          <div className="map-tiles">{tileList(tilesFor(c.x, c.y, c.zoom, w, h)).map((q) => <img key={q.key} src={q.url} alt="" draggable={false} onLoad={() => setLost(false)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; setLost(true) }} style={{ transform: at({ x: (q.x / 2 ** c.zoom - c.x) * px + w / 2, y: (q.y / 2 ** c.zoom - c.y) * px + h / 2 }) }} />)}</div>
          {!shapes.length && <i className="map-edge" style={{ width: edge, height: edge, transform: `${at(home)} translate(-50%, -50%)` }} />}
          <svg className="area-shapes" width={w} height={h} aria-hidden="true">{shapes.map((s, i) => ({ s, i })).toReversed().map(({ s, i }) => <polygon key={s.key} className={cx(s.key === picked && 'is-on', s.wrong && 'is-wrong')} style={{ color: `var(--guest-${i % 8})` }} points={s.corners.map((p) => { const q = on(p); return `${q.x},${q.y}` }).join(' ')} onClick={() => onPick(s.key)} />)}</svg>
          <i className="map-shop" style={{ transform: `${at(home)} translate(-50%, -50%)` }}><Icon name="slice" size="sm" /></i>
          {corners.length < 199 && corners.map((_, i) => { const p = middleAfter(corners, i); return <button key={`m${i}`} type="button" className="area-corner is-middle" style={{ transform: `${at(on(p))} translate(-50%, -50%)` }} aria-label={t(`Add a corner after corner ${i + 1}`, `أضف زاوية بعد الزاوية ${i + 1}`)} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={() => { onChange([...corners.slice(0, i + 1), p, ...corners.slice(i + 1)]); onCorner(i + 1) }} /> })}
          {corners.map((p, i) => <button key={i} type="button" className={cx('area-corner', i === corner && 'is-on')} style={{ transform: `${at(on(p))} translate(-50%, -50%)` }} aria-label={t(`Corner ${i + 1} of ${corners.length}. Move it with the arrow keys.`, `الزاوية ${i + 1} من ${corners.length}. حرّكها بأسهم لوحة المفاتيح.`)}
            onFocus={() => onCorner(i)} onPointerDown={(e) => { e.stopPropagation(); if (!e.button) { e.currentTarget.setPointerCapture(e.pointerId); onCorner(i) } }} onPointerMove={drag(i)} onKeyDown={nudge(i)} />)}
        </>}
        {lost && <p className="map-lost">{t('The map needs the internet. The areas are kept.', 'تحتاج الخريطة إلى الإنترنت. المناطق محفوظة.')}</p>}
      </div>
      <div className="map-zoom"><IconButton icon="plus" label={t('Closer', 'تقريب')} disabled={c.zoom >= MAP.maxZoom} onClick={() => zoomBy(1)} /><IconButton icon="minus" label={t('Further away', 'إبعاد')} disabled={c.zoom <= MAP.minZoom} onClick={() => zoomBy(-1)} /></div>
      <a className="map-credit" dir="ltr" href={MAP.creditUrl} target="_blank" rel="noreferrer">{MAP.credit}</a>
    </div>
  )
}
