import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { chairs, CHAIR, labelFit, middle, nameOf, spotKinds, toneOf, tones, type Floor, type Spot } from '@hbz/fixtures'
import { pick, type Lang } from '@hbz/shared'
import type { ColorToken } from '@hbz/tokens'

const colour = (t: ColorToken) => `var(--${t.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())})`
export const toneStyle = (s: Spot): CSSProperties => { const [back, front] = tones[toneOf(s)]; return { background: colour(back), color: colour(front) } }
/** Where an object lies on the sheet. `scale` is pixels per centimetre. */
export const spotStyle = (s: Spot, scale: number): CSSProperties => ({ width: s.w * scale, height: s.h * scale, transform: `translate(${s.x * scale}px, ${s.y * scale}px) rotate(${s.turn}deg)` })
export function SpotIcon({ kind }: { kind: Spot['kind'] }) { return <svg className="plan-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={spotKinds[kind].icon} /></svg> }

/** The drawing of one object, without its place. Words always stand upright, also on a turned object. */
export function SpotArt({ spot: s, scale, lang, table, look, badge }: { spot: Spot; scale: number; lang: Lang; table?: { number: string; seats: number }; look?: string; badge?: ReactNode }) {
  const turned = Math.abs(((s.turn % 180) + 180) % 180 - 90) < 45, w = (turned ? s.h : s.w) * scale, h = (turned ? s.w : s.h) * scale, upright = { transform: `rotate(${-s.turn}deg)` }
  if (table) return <>
    {chairs(s, table.seats).map((c, i) => <i key={i} className="plan-chair" style={{ width: CHAIR * scale, height: CHAIR * scale, transform: `translate(${(s.w / 2 + c.x - CHAIR / 2) * scale}px, ${(s.h / 2 + c.y - CHAIR / 2) * scale}px)` }} />)}
    <span className={`plan-body plan-table${s.round ? ' is-round' : ''} ${look ?? ''}`}><span className="plan-label" style={upright}><b className="plan-no" dir="auto">{table.number}</b></span></span>
    {badge && <span className="plan-badge-at" style={{ transform: `rotate(${-s.turn}deg) translateY(${h / 2}px)` }}><span className="plan-badge">{badge}</span></span>}
  </>
  const name = pick(lang, nameOf(s)), fit = spotKinds[s.kind].quiet && !s.name ? 'none' : labelFit(name, w, h)
  return <span className={`plan-body plan-${s.kind}${s.round ? ' is-round' : ''}`} style={toneStyle(s)}>{fit !== 'none' && <span className="plan-label" style={{ ...upright, width: w }}>{fit !== 'name' && <SpotIcon kind={s.kind} />}{fit !== 'icon' && <span dir="auto">{name}</span>}</span>}</span>
}

export const zoomSteps = { in: 1.25, out: 0.8, min: 0.02, max: 4 }
/** The width that a floor may use, measured again when the window changes. */
export function useRoom() {
  const ref = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0)
  useEffect(() => { const el = ref.current; if (!el) return; const seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect() }, [])
  return [ref, width] as const
}
type Seen = { number: string; seats: number; label: string; look?: string; badge?: ReactNode; onClick?: () => void }
/** The finished plan, to look at: floors, zoom, and tables that can be pressed. The room itself is never mirrored. */
export function PlanMap({ floors, lang, table, start = 0, focus, least = 0, counts }: { floors: Floor[]; lang: Lang; table: (tableId: string) => Seen | undefined; start?: number; /** Bring this object into sight; a new `n` does it again. */ focus?: { id: string; n: number }; /** Pixels per centimetre that a floor is never smaller than. */ least?: number; /** How many tables of a floor need someone. */ counts?: number[] }) {
  const t = (en: string, ar: string) => pick(lang, [en, ar]), [at, setAt] = useState(start), [own, setOwn] = useState<number | null>(null), [box, width] = useRoom()
  const floor = floors[Math.min(at, floors.length - 1)], /* The whole floor on the screen, in both directions. */ fit = floor && width ? Math.min(width / floor.w, (innerHeight * 0.7) / floor.h) : 0, scale = own ?? Math.max(fit, least)
  const wanted = useRef(focus)
  wanted.current = focus
  useEffect(() => { const i = floors.findIndex((f) => f.spots.some((s) => s.id === focus?.id)); if (i >= 0) setAt(i) }, [focus?.id, focus?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current, s = floor?.spots.find((x) => x.id === wanted.current?.id)
    if (!el || !s || !scale) return
    const m = middle(s)
    // lint-ok: the room is never mirrored
    el.scrollTo({ left: m.x * scale - el.clientWidth / 2, top: m.y * scale - el.clientHeight / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [focus?.n, floor?.id, scale > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!floor) return null
  const zoom = (k: number) => setOwn(Math.max(zoomSteps.min, Math.min(zoomSteps.max, scale * k)))
  return (
    <div className="plan">
      <div className="plan-bar">
        {floors.length > 1 && <div className="plan-floors" role="group" aria-label={t('Floors', 'الطوابق')}>{floors.map((f, i) => <button key={f.id} type="button" aria-pressed={f === floor} onClick={() => setAt(i)}>{pick(lang, f.name)}{!!counts?.[i] && <b className="count">{counts[i]}</b>}</button>)}</div>}
        <div className="plan-zoom"><button type="button" aria-label={t('Further away', 'إبعاد')} onClick={() => zoom(zoomSteps.out)}>−</button><button type="button" onClick={() => setOwn(fit)}>{t('Whole floor', 'الطابق كله')}</button><button type="button" aria-label={t('Closer', 'تقريب')} onClick={() => zoom(zoomSteps.in)}>+</button></div>
      </div>
      <div ref={box} className="plan-view" dir="ltr" role="region" aria-label={t(`Plan: ${floor.name[0]}`, `المخطط: ${floor.name[1]}`)} tabIndex={0}>
        {scale > 0 && <div className="plan-sheet" style={{ width: floor.w * scale, height: floor.h * scale }}>
          {floor.spots.map((s) => {
            const seen = s.tableId ? table(s.tableId) : undefined, cls = `plan-spot${focus?.id === s.id ? ' is-wanted' : ''}`, style = spotStyle(s, scale)
            if (!seen) return s.kind === 'TABLE' ? null : <div key={s.id} className={cls} style={style} title={pick(lang, nameOf(s))}><SpotArt spot={s} scale={scale} lang={lang} /></div>
            const art = <SpotArt spot={s} scale={scale} lang={lang} table={seen} {...(seen.look ? { look: seen.look } : {})} badge={seen.badge} />
            return seen.onClick ? <button key={s.id} type="button" className={cls} style={style} aria-label={seen.label} onClick={seen.onClick}>{art}</button> : <div key={s.id} role="img" aria-label={seen.label} className={cls} style={style}>{art}</div>
          })}
        </div>}
      </div>
    </div>
  )
}
