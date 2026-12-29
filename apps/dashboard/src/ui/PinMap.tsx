'use client'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { areas, distanceKm, fromWorld, inDeliveryArea, MAP, pointOf, tileList, tilesFor, toWorld, worldLength, type Address, type Point } from '@/lib/api'
import { cx } from '@/lib/format'
import { usePick, useT, useWorld } from '@/lib/store'
import { Icon } from './icons'
import { IconButton } from './index'

const round = (p: Point): Point => ({ latitude: Math.round(p.latitude * 1e5) / 1e5, longitude: Math.round(p.longitude * 1e5) / 1e5 })

/** A small street map with one pin, always in the middle. With onPick the map moves under the pin: drag, click, arrow keys. */
export function PinMap({ at, onPick, shop, km, label, zoom: first = 16 }: { at: Point; onPick?: (p: Point) => void; /** The restaurant and how far it delivers. */ shop?: Point; km?: number; label: string; zoom?: number }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [zoom, setZoom] = useState(first), [lost, setLost] = useState(false)
  const grab = useRef<{ x: number; y: number; wx: number; wy: number; far: boolean } | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const seen = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  const { w, h } = size, px = MAP.tile * 2 ** zoom, c = toWorld(at), place = (x: number, y: number) => `translate(${(x - c.x) * px + w / 2}px, ${(y - c.y) * px + h / 2}px)`
  const go = (x: number, y: number) => onPick?.(round(fromWorld(x, y))), step = (dx: number, dy: number) => go(c.x + dx / px, c.y + dy / px)
  const zoomBy = (d: number) => setZoom((z) => Math.max(MAP.minZoom, Math.min(MAP.maxZoom, z + d)))
  const down = (e: PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, wx: c.x, wy: c.y, far: false } }
  const move = (e: PointerEvent) => { const g = grab.current; if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (Math.hypot(dx, dy) > 5) g.far = true; if (g.far) go(g.wx - dx / px, g.wy - dy / px) }
  const up = (e: PointerEvent) => { const g = grab.current, r = box.current?.getBoundingClientRect(); grab.current = null; if (g && !g.far && r) step(e.clientX - r.x - r.width / 2, e.clientY - r.y - r.height / 2) }
  const key = (e: KeyboardEvent) => { const by = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, [number, number]>)[e.key]; if (by) { e.preventDefault(); step(...by) } else if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1) }
  const home = shop && toWorld(shop), edge = shop && km ? worldLength(shop, km) * px * 2 : 0
  return (
    <div className={cx('map', onPick && 'is-pick')}>
      <div ref={box} className="map-view" role={onPick ? 'application' : 'img'} aria-label={onPick ? `${label}. ${t('Move the map with the arrow keys.', 'حرّك الخريطة بأسهم لوحة المفاتيح.')}` : label} {...(onPick ? { tabIndex: 0, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: () => { grab.current = null }, onKeyDown: key } : {})}>
        {w > 0 && <div className="map-tiles">{tileList(tilesFor(c.x, c.y, zoom, w, h)).map((q) => <img key={q.key} src={q.url} alt="" draggable={false} onLoad={() => setLost(false)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; setLost(true) }} style={{ transform: place(q.x / 2 ** zoom, q.y / 2 ** zoom) }} />)}</div>}
        {w > 0 && home && edge > 0 && <i className="map-edge" style={{ width: edge, height: edge, transform: `${place(home.x, home.y)} translate(-50%, -50%)` }} />}
        {w > 0 && home && (home.x !== c.x || home.y !== c.y) && <i className="map-shop" style={{ transform: `${place(home.x, home.y)} translate(-50%, -50%)` }}><Icon name="slice" size="sm" /></i>}
        <svg className="map-pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 23.5C6.5 17 4 13.5 4 9.5a8 8 0 0 1 16 0C20 13.5 17.5 17 12 23.5Z" /><circle cx="12" cy="9.5" r="3" /></svg>
        {lost && <p className="map-lost">{t('The map needs the internet. The pin is kept.', 'تحتاج الخريطة إلى الإنترنت. الدبوس محفوظ.')}</p>}
      </div>
      {onPick && <div className="map-zoom"><IconButton icon="plus" label={t('Closer', 'تقريب')} disabled={zoom >= MAP.maxZoom} onClick={() => zoomBy(1)} /><IconButton icon="minus" label={t('Further away', 'إبعاد')} disabled={zoom <= MAP.minZoom} onClick={() => zoomBy(-1)} /></div>}
      <a className="map-credit" dir="ltr" href={MAP.creditUrl} target="_blank" rel="noreferrer">{MAP.credit}</a>
    </div>
  )
}

/** The way to a point in the phone's own map app. */
export const wayTo = (p: Point) => `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`
/** The way to the door in the phone's own map app. Without a pin only the area is searched, never the name of a person. */
export const mapsLink = (a: Address) => { const p = pointOf(a); return p ? wayTo(p) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a.area, a.city].filter(Boolean).join(', '))}` }

/** Where an order goes: the pin on the map, and a link for the way there. */
export function AddressMap({ address }: { address: Address }) {
  const t = useT(), { settings } = useWorld(), at = pointOf(address)
  return <div className="stack-s">{at ? <PinMap at={at} shop={settings} label={t(`Map: ${address.line1}, ${address.area}`, `الخريطة: ${address.line1}، ${address.area}`)} /> : <p className="note">{t('This address has no pin on the map.', 'لا دبوس على الخريطة لهذا العنوان.')}</p>}<a className="btn btn-quiet" href={mapsLink(address)} target="_blank" rel="noreferrer"><Icon name="pin" />{t('Open in maps', 'افتح في الخرائط')}</a></div>
}

/** Pin for an order by phone: starts in the middle of the area they named. */
export function PinPicker({ at, onPick, area, onArea }: { at?: Point; onPick: (p: Point | undefined) => void; area: string; onArea: (name: string) => void }) {
  const t = useT(), say = usePick(), { settings } = useWorld(), far = at && distanceKm(settings, at), ok = !at || inDeliveryArea(settings, at)
  return (
    <div className="stack-s">
      <div className="field"><label htmlFor="area">{t('Area', 'المنطقة')}</label><div className="input"><select id="area" value={area} onChange={(e) => { const a = areas.find((x) => x.name[0] === e.target.value); onArea(e.target.value); onPick(a && round(a)) }}><option value="">{t('Choose', 'اختر')}</option>{areas.map((a) => <option key={a.name[0]} value={a.name[0]}>{say(a.name)}</option>)}</select></div></div>
      {at && <><PinMap at={at} onPick={onPick} shop={settings} km={settings.deliveryKm} label={t('Place of the delivery', 'مكان التوصيل')} />
        <p className={cx('note', !ok && 'note-warn')}><Icon name={ok ? 'check' : 'alert'} /><span>{ok ? t('Move the map until the pin is on their door.', 'حرّك الخريطة حتى يصبح الدبوس على بابهم.') : t(`We deliver up to ${settings.deliveryKm} km. This is ${far?.toFixed(1)} km away.`, `نوصل حتى ${settings.deliveryKm} كم. هذا المكان على بعد ${far?.toFixed(1)} كم.`)}</span></p></>}
    </div>
  )
}
