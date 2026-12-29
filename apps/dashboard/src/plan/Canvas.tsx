'use client'
import { SpotArt, spotStyle, useRoom, zoomSteps } from '@hbz/ui'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Down, type Ref } from 'react'
import { around, middle, moved, nameOf, resized, snapTo, type Floor, type PlanTable, type Spot } from '@/lib/api'
import { useLang, usePick, useT } from '@/lib/store'
import { cx } from '@/ui'

export type Grip = { /** Middle of what is on screen, in centimetres. */ centre: () => { x: number; y: number }; zoom: (k: number | 'fit') => void; at: (clientX: number, clientY: number) => { x: number; y: number; over: boolean } | null; drag: (e: { clientX: number; clientY: number }, spots: Spot[]) => void }
type Box = { x: number; y: number; w: number; h: number }
const sides = [[-1, -1, 'nwse'], [0, -1, 'ns'], [1, -1, 'nesw'], [1, 0, 'ew'], [1, 1, 'nwse'], [0, 1, 'ns'], [-1, 1, 'nesw'], [-1, 0, 'ew']] as const
const PAD = 48, TURN_AT = 30

/** The sheet of paper: pick up, move, turn and stretch. Everything also works with the keyboard and with the fields beside it. */
export function Canvas({ ref, floor, tables, picked, onPick, onEdit, step, onKey }: { ref: Ref<Grip>; floor: Floor; tables: PlanTable[]; picked: string[]; onPick: (ids: string[]) => void; onEdit: (spots: Spot[], key: string) => void; /** Grid in centimetres, 0 for none. */ step: number; onKey: (e: KeyboardEvent) => void }) {
  const t = useT(), say = usePick(), [lang] = useLang(), [box, width] = useRoom(), sheet = useRef<HTMLDivElement>(null), [own, setOwn] = useState<number | null>(null), [lasso, setLasso] = useState<Box | null>(null), count = useRef(0)
  const scale = own ?? (width ? (width - PAD) / floor.w : 0)
  // The window listeners below live for one drag and must see the newest values.
  const live = useRef({ floor, scale, step, onEdit, onPick })
  live.current = { floor, scale, step, onEdit, onPick }
  // Closer or further away keeps the middle in the middle.
  const was = useRef(0)
  useLayoutEffect(() => { const el = box.current, k = was.current ? scale / was.current : 1; was.current = scale; if (el && k !== 1) el.scrollTo((el.scrollLeft + el.clientWidth / 2) * k - el.clientWidth / 2, (el.scrollTop + el.clientHeight / 2) * k - el.clientHeight / 2) }, [scale, box])
  const zoom = (k: number | 'fit') => setOwn(k === 'fit' ? Math.min((width - PAD) / floor.w, (innerHeight * 0.72 - PAD) / floor.h) : Math.max(zoomSteps.min, Math.min(zoomSteps.max, scale * k)))
  const at = (x: number, y: number) => { const r = sheet.current?.getBoundingClientRect(), v = box.current?.getBoundingClientRect(); return r && v ? { x: (x - r.x) / live.current.scale, y: (y - r.y) / live.current.scale, over: x >= v.x && x <= v.x + v.width && y >= v.y && y <= v.y + v.height } : null }
  /** Follows the pointer until it is let go, also outside the sheet. */
  const follow = (e: { clientX: number; clientY: number }, go: (dx: number, dy: number, e: PointerEvent) => void, end?: () => void, least = 3) => {
    const x = e.clientX, y = e.clientY, stop = new AbortController(), o = { signal: stop.signal }
    let far = false
    addEventListener('pointermove', (m) => { if (!far && Math.hypot(m.clientX - x, m.clientY - y) < least) return; far = true; go((m.clientX - x) / live.current.scale, (m.clientY - y) / live.current.scale, m) }, o)
    const done = () => { stop.abort(); end?.() }
    addEventListener('pointerup', done, o); addEventListener('pointercancel', done, o)
  }
  const drag = (e: { clientX: number; clientY: number }, spots: Spot[]) => {
    const key = `drag${count.current++}`, lead = spots[0]
    if (!lead) return
    follow(e, (dx, dy) => { const { floor: f, step: s, onEdit: edit } = live.current; edit(moved(f, spots, snapTo(lead.x + dx, s) - lead.x, snapTo(lead.y + dy, s) - lead.y), key) })
  }
  useImperativeHandle(ref, () => ({ zoom, at, drag, centre: () => { const v = box.current?.getBoundingClientRect(), /* The page may be scrolled, and the save bar covers the lowest part. */ top = v && Math.max(v.top, 0), low = v && Math.min(v.bottom, innerHeight - 100), p = v && at(v.x + v.width / 2, low! > top! ? (top! + low!) / 2 : v.y + v.height / 2); return p ? { x: Math.max(0, Math.min(floor.w, p.x)), y: Math.max(0, Math.min(floor.h, p.y)) } : { x: floor.w / 2, y: floor.h / 2 } } }))
  useEffect(() => { const el = box.current; if (!el) return; const wheel = (e: WheelEvent) => { if (!e.ctrlKey) return; e.preventDefault(); setOwn(Math.max(zoomSteps.min, Math.min(zoomSteps.max, live.current.scale * (e.deltaY < 0 ? 1.1 : 0.9)))) }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel) }, [box])

  const down = (e: Down, s: Spot) => {
    if (e.button) return
    e.stopPropagation()
    if (e.shiftKey || e.ctrlKey || e.metaKey) { onPick(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id]); return }
    const ids = picked.includes(s.id) ? picked : [s.id]
    if (ids !== picked) onPick(ids)
    drag(e, [s, ...floor.spots.filter((x) => x.id !== s.id && ids.includes(x.id))])
  }
  // On empty floor a mouse draws a box around things. A finger moves the sheet, as everywhere on a phone.
  const empty = (e: Down) => {
    if (e.button || e.target !== e.currentTarget && !(e.target as HTMLElement).dataset['paper']) return
    if (!e.shiftKey) onPick([])
    const from = e.pointerType === 'mouse' && at(e.clientX, e.clientY), before = e.shiftKey ? picked : []
    if (!from) return
    follow(e, (dx, dy) => {
      const b = { x: Math.min(from.x, from.x + dx), y: Math.min(from.y, from.y + dy), w: Math.abs(dx), h: Math.abs(dy) }
      setLasso(b)
      const caught = live.current.floor.spots.filter((s) => { const q = around(s); return s.kind === 'ZONE' ? q.x >= b.x && q.y >= b.y && q.x + q.w <= b.x + b.w && q.y + q.h <= b.y + b.h : q.x < b.x + b.w && q.x + q.w > b.x && q.y < b.y + b.h && q.y + q.h > b.y }).map((s) => s.id)
      live.current.onPick([...new Set([...before, ...caught])])
    }, () => setLasso(null))
  }
  const stretch = (e: Down, s: Spot, sx: -1 | 0 | 1, sy: -1 | 0 | 1) => { if (e.button) return; e.stopPropagation(); const key = `drag${count.current++}`; follow(e, (dx, dy) => live.current.onEdit([resized(s, sx, sy, dx, dy, live.current.step)], key), undefined, 1) }
  const turn = (e: Down, s: Spot) => { if (e.button) return; e.stopPropagation(); const key = `drag${count.current++}`, m = middle(s); follow(e, (_dx, _dy, p) => { const q = at(p.clientX, p.clientY); if (q) live.current.onEdit([{ ...s, turn: (snapTo((Math.atan2(q.y - m.y, q.x - m.x) * 180) / Math.PI + 90, p.altKey ? 1 : 15) + 360) % 360 }], key) }, undefined, 1) }
  const one = picked.length === 1 ? floor.spots.find((s) => s.id === picked[0]) : undefined, big = one && Math.min(one.w, one.h) * scale > 60
  // Lines never closer than a few pixels.
  const grid = [step || 10, 50, 100, 500].find((g) => g * scale >= 12) ?? 1000
  return (
    <div ref={box} className="plan-view pe-view" dir="ltr" role="region" aria-label={t(`Edit: ${floor.name[0]}`, `تعديل: ${floor.name[1]}`)} onPointerDown={empty} onKeyDown={onKey} tabIndex={0}>
      {scale > 0 && <div ref={sheet} className="plan-sheet" data-paper="1" style={{ width: floor.w * scale, height: floor.h * scale }}>
        <div className="pe-grid" style={{ backgroundSize: `${grid * scale}px ${grid * scale}px` }} />
        {floor.spots.map((s) => {
          const table = tables.find((x) => x.id === s.tableId), on = picked.includes(s.id), name = table ? t(`Table ${table.number}`, `طاولة ${table.number}`) : say(nameOf(s))
          return <div key={s.id} role="button" tabIndex={0} aria-pressed={on} aria-label={name} title={name} className={cx('plan-spot', on && 'is-picked', s.staffOnly && 'is-hidden-room')} style={spotStyle(s, scale)} onPointerDown={(e) => down(e, s)} onFocus={(e) => { if (!on && e.currentTarget.matches(':focus-visible')) onPick([s.id]) }}><SpotArt spot={s} scale={scale} lang={lang} {...(table ? { table } : {})} /></div>
        })}
        {one && <div className="pe-frame" style={spotStyle(one, scale)}>
          {sides.filter(([x, y]) => big || (x && y)).map(([x, y, cur]) => <i key={`${x}${y}`} className="pe-handle" style={{ insetInlineStart: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%`, cursor: `${cur}-resize` }} onPointerDown={(e) => stretch(e, one, x, y)} />)}
          <i className="pe-handle pe-turn" title={t('Turn', 'تدوير')} style={{ insetInlineStart: '50%', top: -TURN_AT }} onPointerDown={(e) => turn(e, one)} />
        </div>}
        {lasso && <div className="pe-lasso" style={{ width: lasso.w * scale, height: lasso.h * scale, transform: `translate(${lasso.x * scale}px, ${lasso.y * scale}px)` }} />}
      </div>}
    </div>
  )
}
