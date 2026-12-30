'use client'
import { PlanMap, SpotIcon, zoomSteps } from '@hbz/ui'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { freePlace, guestFloors, keepIn, moved, newId, spotKinds, type Floor, type SpotKind, type Text } from '@/lib/api'
import { counted, seats } from '@/lib/format'
import { Connected } from '@/lib/connect'
import { planSource } from '@/office/plan-source'
import { useLang, usePick, useT, useWorld } from '@/lib/store'
import { Page } from '@/office/parts'
import { Canvas, type Grip } from '@/plan/Canvas'
import { copies, editSpots, makeSpot, nextNumber, putSpots, tablePresets, useDraft, type Preset } from '@/plan/draft'
import { Inspector } from '@/plan/Inspector'
import { Button, IconButton, Segmented } from '@/ui'
import { toast } from '@/ui/toast'

type Group = 'tables' | 'service' | 'guests' | 'staff' | 'building'
const groups: [Group, Text][] = [['tables', ['Tables', 'طاولات']], ['service', ['Kitchen and service', 'المطبخ والخدمة']], ['guests', ['For guests', 'للضيوف']], ['staff', ['Only for staff', 'للموظفين']], ['building', ['Building', 'المبنى']]]
const kindsOf = (g: Group) => (Object.keys(spotKinds) as SpotKind[]).filter((k) => k !== 'TABLE' && k !== 'CLOSED' && spotKinds[k].group === g)
const wrong: Record<string, Text> = { NUMBER: ['Every table needs its own number or name.', 'كل طاولة تحتاج رقمًا أو اسمًا خاصًا بها.'], SEATS: ['Every table needs at least one seat.', 'كل طاولة تحتاج مقعدًا واحدًا على الأقل.'], SIZE: ['A size is not possible.', 'هناك مقاس غير ممكن.'], PLACE: ['A table stands in two places.', 'هناك طاولة في مكانين.'], NO_FLOOR: ['At least one floor is needed.', 'يلزم طابق واحد على الأقل.'] }

export default function FloorPlanPage() { return <Connected make={planSource}><FloorPlan /></Connected> }
function FloorPlan() {
  const t = useT(), say = usePick(), [lang] = useLang(), w = useWorld(), plan = useDraft(), { draft, change } = plan
  const [floorId, setFloorId] = useState(''), [picked, setPicked] = useState<string[]>([]), [group, setGroup] = useState<Group>('tables'), [step, setStep] = useState(10), [view, setView] = useState<'edit' | 'guest'>('edit')
  const floor = draft.floors.find((f) => f.id === floorId) ?? (draft.floors[0] as Floor), spots = floor.spots.filter((s) => picked.includes(s.id)), grip = useRef<Grip>(null), dragged = useRef(false)
  const goFloor = (id: string) => { setFloorId(id); setPicked([]) }

  const add = (p: Preset, at?: { x: number; y: number }) => {
    const c = at ?? grip.current?.centre() ?? { x: floor.w / 2, y: floor.h / 2 }
    const made = makeSpot(p, c.x, c.y), s = at || p.kind === 'ZONE' ? keepIn(floor, made) : freePlace(floor, made)
    change((d) => putSpots(floor.id, [s], s.tableId ? [{ id: s.tableId, number: nextNumber(d.tables), seats: p.seats ?? 4 }] : [])(d), at ? `drag-new:${s.id}` : undefined)
    setPicked([s.id])
    return s
  }
  // From the list onto the floor. A finger taps instead, because it also scrolls the page.
  const pull = (e: PointerEvent, p: Preset) => {
    dragged.current = false
    if (e.button || e.pointerType === 'touch') return
    const x = e.clientX, y = e.clientY, stop = new AbortController(), o = { signal: stop.signal }
    addEventListener('pointermove', (m) => { if (Math.hypot(m.clientX - x, m.clientY - y) < 6) return; dragged.current = true; const at = grip.current?.at(m.clientX, m.clientY); if (!at?.over) return; stop.abort(); const s = add(p, at); grip.current?.drag(m, [s]) }, o)
    addEventListener('pointerup', () => stop.abort(), o); addEventListener('pointercancel', () => stop.abort(), o)
  }
  const chip = (p: Preset, name: string) => <button key={name} type="button" className="pill" onPointerDown={(e) => pull(e, p)} onClick={() => { if (!dragged.current) add(p); dragged.current = false }}><SpotIcon kind={p.kind} />{name}</button>

  const remove = () => {
    const busy = spots.filter((s) => w.tables.some((x) => x.id === s.tableId && x.sessionId)), gone = spots.filter((s) => !busy.includes(s)), ids = gone.map((s) => s.id), tables = gone.map((s) => s.tableId)
    if (busy.length) toast({ text: ['Guests sit at a table you chose. That one stays.', 'يجلس ضيوف على طاولة اخترتها. ستبقى مكانها.'], tone: 'bad' })
    if (!gone.length) return
    change((d) => ({ ...d, floors: d.floors.map((f) => (f.id === floor.id ? { ...f, spots: f.spots.filter((s) => !ids.includes(s.id)) } : f)), tables: d.tables.filter((x) => !tables.includes(x.id)) }))
    setPicked(busy.map((s) => s.id))
  }
  const copy = () => { const c = copies(spots, draft.tables), next = moved(floor, c.spots, 30, 30); change(putSpots(floor.id, next, c.tables)); setPicked(next.map((s) => s.id)) }
  const nudge = (dx: number, dy: number) => change(editSpots(floor.id, moved(floor, spots, dx, dy)), `nudge:${picked.join()}`)
  const key = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, far = (step || 1) * (e.shiftKey ? 10 : 1), move = ({ arrowleft: [-far, 0], arrowright: [far, 0], arrowup: [0, -far], arrowdown: [0, far] } as Record<string, [number, number]>)[k]
    if (move && spots.length) nudge(...move)
    else if (ctrl && k === 'a') setPicked(floor.spots.map((s) => s.id))
    else if (ctrl && k === 'd' && spots.length) copy()
    else if ((k === 'delete' || k === 'backspace') && spots.length) remove()
    else if (k === 'r' && !ctrl && spots.length) change(editSpots(floor.id, spots.map((s) => keepIn(floor, { ...s, turn: (s.turn + 15) % 360 }))), `turn:${picked.join()}`)
    else if (k === 'escape') setPicked([])
    else return
    e.preventDefault()
  }
  const { undo, redo } = plan
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('input, select, textarea, dialog')) return; const k = e.key.toLowerCase(); if (k === 'y' || (k === 'z' && e.shiftKey)) redo(); else if (k === 'z') undo(); else return; e.preventDefault() }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  })
  const addFloor = () => { const n = draft.floors.length + 1, f: Floor = { id: newId(), name: [`Floor ${n}`, `الطابق ${n}`], w: floor.w, h: floor.h, spots: [] }; change((d) => ({ ...d, floors: [...d.floors, f] })); goFloor(f.id) }
  const gone = w.tables.filter((x) => draft.known.includes(x.id) && !draft.tables.some((y) => y.id === x.id)).map((x) => x.number)

  return (
    <Page intro={t('Draw your restaurant as it is: any room, any number of floors, tables where they stand. Waiters and guests see it after you save.', 'ارسم مطعمك كما هو: أي غرفة وأي عدد من الطوابق والطاولات في أماكنها. يراه النُدُل والضيوف بعد الحفظ.')} end={<Segmented label={t('Show', 'اعرض')} value={view} onChange={setView} options={[{ value: 'edit', label: t('Arrange', 'رتّب') }, { value: 'guest', label: t('As guests see it', 'كما يراه الضيوف') }]} />}>
      {/* Always here and above the plan: it never lies on a table, and nothing moves when the first change is made. */}
      <div className="pe-save"><div className="grow" role="status">
        {plan.conflict ? <><b className="label">{t('Someone else saved the plan while you were working.', 'حفظ شخص آخر المخطط أثناء عملك.')}</b><p className="small">{t('Take their plan, or go on with yours.', 'خذ مخططه أو تابع بمخططك.')}</p></> : <><b className="label">{plan.problem ? say(wrong[plan.problem] ?? ['', '']) : !plan.dirty ? t('Everything is saved.', 'كل شيء محفوظ.') : t('Not saved yet. Everyone still sees the old plan.', 'لم يُحفظ بعد. ما زال الجميع يرى المخطط القديم.')}</b>{gone.length > 0 && <p className="small">{t(`Deleted with their QR codes: table ${gone.join(', ')}.`, `ستُحذف مع رموزها: طاولة ${gone.join('، ')}.`)}</p>}</>}
      </div>{plan.conflict ? <><Button onClick={() => { plan.drop(); setPicked([]) }}>{t('Take theirs', 'خذ مخططه')}</Button><Button tone="primary" onClick={plan.keepMine}>{t('Go on with mine', 'تابع بمخططي')}</Button></> : <><Button disabled={!plan.dirty} onClick={() => { plan.drop(); setPicked([]) }}>{t('Throw away', 'تجاهل التغييرات')}</Button><Button tone="primary" disabled={!plan.dirty || plan.busy || !!plan.problem} icon="check" onClick={() => void plan.save()}>{t('Save the plan', 'احفظ المخطط')}</Button></>}</div>
      {view === 'guest' ? <PlanMap floors={guestFloors({ version: 0, floors: draft.floors })} start={draft.floors.indexOf(floor)} lang={lang} least={0.3} table={(id) => { const x = draft.tables.find((y) => y.id === id); return x && { number: x.number, seats: x.seats, label: `${t(`Table ${x.number}`, `طاولة ${x.number}`)}, ${t(`${x.seats} seats`, counted(x.seats, seats))}` } }} /> : (
        <div className="pe">
          <div className="pe-main">
            <div className="pe-bar"><div className="plan-floors" role="group" aria-label={t('Floors', 'الطوابق')}>{draft.floors.map((f) => <button key={f.id} type="button" aria-pressed={f === floor} onClick={() => goFloor(f.id)}>{say(f.name) || '…'}</button>)}</div><Button icon="plus" onClick={addFloor}>{t('Add a floor', 'أضف طابقًا')}</Button>
              <span className="pe-steps"><IconButton icon="undo2" className="flip" label={t('Undo', 'تراجع')} disabled={!plan.canUndo} onClick={undo} /><IconButton icon="undo2" className="redo" label={t('Again', 'إعادة')} disabled={!plan.canRedo} onClick={redo} /></span>
              <div className="plan-zoom"><button type="button" aria-label={t('Further away', 'إبعاد')} onClick={() => grip.current?.zoom(zoomSteps.out)}>−</button><button type="button" onClick={() => grip.current?.zoom('fit')}>{t('Whole floor', 'الطابق كله')}</button><button type="button" aria-label={t('Closer', 'تقريب')} onClick={() => grip.current?.zoom(zoomSteps.in)}>+</button></div></div>
            <Segmented label={t('What to add', 'ماذا تضيف')} value={group} onChange={setGroup} options={groups.map(([value, l]) => ({ value, label: say(l) }))} />
            <div className="pe-kinds" role="group" aria-label={t('Tap to add, or drag onto the floor', 'اضغط للإضافة أو اسحب إلى الطابق')}>{group === 'tables' ? tablePresets.map((p) => chip(p, t(`Table for ${p.seats}`, `طاولة لـ ${p.seats}`))) : kindsOf(group).map((k) => chip({ kind: k }, say(spotKinds[k].name)))}</div>
            <Canvas ref={grip} key={floor.id} floor={floor} tables={draft.tables} picked={picked} onPick={setPicked} step={step} onKey={key} onEdit={(next, k) => change(editSpots(floor.id, next), k)} />
          </div>
          <div className="pe-side"><Inspector plan={plan} floor={floor} spots={spots} onPick={setPicked} onFloor={goFloor} onRemove={remove} onCopy={copy} grid={<div className="field"><span className="label">{t('Things jump by', 'خطوة التحريك')}</span><Segmented label={t('Grid', 'الشبكة')} value={step} onChange={setStep} options={[{ value: 0, label: t('Free', 'حر') }, { value: 10, label: t('10 cm', '10 سم') }, { value: 50, label: t('50 cm', '50 سم') }]} /></div>} /></div>
        </div>
      )}
    </Page>
  )
}
