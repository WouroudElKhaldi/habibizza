'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { toneStyle } from '@hbz/ui'
import { keepIn, middle, MIN_SIDE, newId, spotKinds, toneOf, type Floor, type Spot, type Text, type Tone } from '@/lib/api'
import { usePick, useT, useWorld } from '@/lib/store'
import { Button, Card, Field, Icon, IconButton, Switch } from '@/ui'
import { copies, editFloor, editSpots, type Plan } from './draft'

const toneName: Record<Tone, Text> = { plain: ['White', 'أبيض'], sand: ['Sand', 'رملي'], green: ['Light green', 'أخضر فاتح'], dark: ['Dark green', 'أخضر داكن'], gold: ['Gold', 'ذهبي'], red: ['Red', 'أحمر'], blue: ['Blue', 'أزرق'], wall: ['Grey', 'رمادي'] }
const toneKeys = Object.keys(toneName) as Tone[]

/** Takes what is typed as soon as it is a possible number, and puts the last good one back when you leave. */
function NumField({ label, value, onChange, min, suffix, digits = 0 }: { label: string; value: number; onChange: (v: number) => void; min?: number; suffix?: string; digits?: number }) {
  const shown = String(Number(value.toFixed(digits))), [text, setText] = useState(shown), [here, setHere] = useState(false)
  useEffect(() => { if (!here) setText(shown) }, [shown, here])
  const ok = (s: string) => { const v = Number(s.trim().replace(',', '.')); return s.trim() && Number.isFinite(v) && (min === undefined || v >= min) ? v : null }
  return <Field label={label} inputMode="decimal" dir="ltr" value={here ? text : shown} onFocus={() => { setText(shown); setHere(true) }} onBlur={() => setHere(false)} onChange={(e) => { setText(e.target.value); const v = ok(e.target.value); if (v !== null) onChange(v) }} {...(suffix ? { suffix } : {})} />
}

export function Inspector({ plan, floor, spots, onPick, onFloor, onRemove, onCopy, grid }: { grid: ReactNode; plan: Plan; floor: Floor; spots: Spot[]; onPick: (ids: string[]) => void; onFloor: (id: string) => void; onRemove: () => void; onCopy: () => void }) {
  const [s] = spots
  if (!s) return <FloorCard key={floor.id} grid={grid} plan={plan} floor={floor} onFloor={onFloor} onPick={onPick} />
  return spots.length > 1 ? <Many {...{ plan, floor, spots, onRemove, onCopy, onFloor }} /> : <One key={s.id} {...{ plan, floor, s, onRemove, onCopy, onFloor }} />
}
type Common = { plan: Plan; floor: Floor; onRemove: () => void; onCopy: () => void; onFloor: (id: string) => void }

function MoveTo({ plan, floor, spots, onFloor }: { plan: Plan; floor: Floor; spots: Spot[]; onFloor: (id: string) => void }) {
  const t = useT(), say = usePick(), ids = spots.map((s) => s.id)
  if (plan.draft.floors.length < 2) return null
  const go = (to: Floor) => { plan.change((d) => ({ ...d, floors: d.floors.map((f) => (f.id === floor.id ? { ...f, spots: f.spots.filter((x) => !ids.includes(x.id)) } : f.id === to.id ? { ...f, spots: [...f.spots, ...spots.map((x) => keepIn(to, x))] } : f)) })); onFloor(to.id) }
  return <div className="field"><label htmlFor="to-floor">{t('Floor', 'الطابق')}</label><div className="input"><select id="to-floor" value={floor.id} onChange={(e) => { const to = plan.draft.floors.find((f) => f.id === e.target.value); if (to) go(to) }}>{plan.draft.floors.map((f) => <option key={f.id} value={f.id}>{say(f.name)}</option>)}</select></div></div>
}
const Actions = ({ onCopy, onRemove, children }: { onCopy: () => void; onRemove: () => void; children?: ReactNode }) => { const t = useT(); return <div className="wrap">{children}<Button icon="copy" onClick={onCopy}>{t('Copy', 'نسخ')}</Button><Button tone="danger" onClick={onRemove}>{t('Delete', 'حذف')}</Button></div> }

function One({ plan, floor, s, onRemove, onCopy, onFloor }: Common & { s: Spot }) {
  const t = useT(), say = usePick(), w = useWorld(), kind = spotKinds[s.kind], table = plan.draft.tables.find((x) => x.id === s.tableId), busy = !!w.tables.find((x) => x.id === s.tableId)?.sessionId
  const set = (o: Partial<Spot>, key?: string) => plan.change(editSpots(floor.id, [keepIn(floor, { ...s, ...o })]), key && `${key}:${s.id}`)
  // A new size grows from the middle, so the thing stays where it is.
  const size = (w2: number, h2: number, key: string) => { const m = middle(s); set({ w: w2, h: h2, x: m.x - w2 / 2, y: m.y - h2 / 2 }, key) }
  const setTable = (o: { number?: string; seats?: number }, key: string) => plan.change((d) => ({ ...d, tables: d.tables.map((x) => (x.id === s.tableId ? { ...x, ...o } : x)) }), `${key}:${s.id}`)
  const rename = (i: 0 | 1, v: string) => { const n = s.name ?? ['', ''], next: Text = i ? [n[0], v] : [v, n[1]]; plan.change(editFloor(floor.id, (f) => ({ ...f, spots: f.spots.map((x) => { if (x.id !== s.id) return x; const { name: _old, ...rest } = x; return next[0] || next[1] ? { ...rest, name: next } : rest }) })), `name${i}:${s.id}`) }
  const layer = (up: boolean) => plan.change(editFloor(floor.id, (f) => { const rest = f.spots.filter((x) => x.id !== s.id); return { ...f, spots: up ? [...rest, s] : [s, ...rest] } }))
  const twice = !!table && plan.draft.tables.some((x) => x.id !== table.id && x.number.trim() === table.number.trim())
  return (
    <Card title={table ? t(`Table ${table.number}`, `طاولة ${table.number}`) : say(kind.name)}>
      {table ? <>
        <div className="two"><Field label={t('Number or name', 'الرقم أو الاسم')} value={table.number} onChange={(e) => setTable({ number: e.target.value }, 'number')} error={twice ? t('Used twice', 'مكرر') : !table.number.trim() ? t('Needed', 'مطلوب') : null} /><NumField label={t('Seats', 'المقاعد')} value={table.seats} min={1} onChange={(v) => setTable({ seats: Math.round(v) }, 'seats')} /></div>
        {busy && <p className="note">{t('Guests sit here now. You can move the table, but not delete it.', 'يجلس ضيوف هنا الآن. يمكنك نقل الطاولة لا حذفها.')}</p>}
      </> : <div className="two"><Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" placeholder={kind.name[0]} value={s.name?.[0] ?? ''} onChange={(e) => rename(0, e.target.value)} /><Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" placeholder={kind.name[1]} value={s.name?.[1] ?? ''} onChange={(e) => rename(1, e.target.value)} /></div>}
      <div className="two"><NumField label={t('Width', 'العرض')} value={s.w} min={MIN_SIDE} suffix={t('cm', 'سم')} onChange={(v) => size(v, s.h, 'w')} /><NumField label={t('Depth', 'العمق')} value={s.h} min={MIN_SIDE} suffix={t('cm', 'سم')} onChange={(v) => size(s.w, v, 'h')} /></div>
      <div className="row bottom"><NumField label={t('Turned', 'التدوير')} value={s.turn} suffix="°" onChange={(v) => set({ turn: ((v % 360) + 360) % 360 }, 'turn')} /><Button icon="turn" onClick={() => set({ turn: (s.turn + 90) % 360 })}>{t('Quarter turn', 'ربع دورة')}</Button></div>
      <Switch on={!!s.round} onChange={(round) => set({ round })} label={t('Round', 'مستدير')} />
      {!table && <>
        <div className="field"><span className="label">{t('Colour', 'اللون')}</span><div className="pe-tones">{toneKeys.map((k) => <button key={k} type="button" aria-label={say(toneName[k])} title={say(toneName[k])} aria-pressed={toneOf(s) === k} onClick={() => set({ tone: k })}><i style={toneStyle({ ...s, tone: k })}>{toneOf(s) === k && <Icon name="check" size="sm" />}</i></button>)}</div></div>
        <Switch on={!!s.staffOnly} onChange={(staffOnly) => set({ staffOnly })} label={t('Only for staff', 'للموظفين فقط')} hint={t('Guests see a closed room without its name.', 'يرى الضيوف غرفة مغلقة بلا اسم.')} />
      </>}
      <MoveTo plan={plan} floor={floor} spots={[s]} onFloor={onFloor} />
      <div className="wrap"><Button onClick={() => layer(true)}>{t('To the front', 'إلى الأمام')}</Button><Button onClick={() => layer(false)}>{t('To the back', 'إلى الخلف')}</Button></div>
      <Actions onCopy={onCopy} onRemove={onRemove}>{table && <Button onClick={() => plan.change(editFloor(floor.id, (f) => ({ ...f, spots: f.spots.filter((x) => x.id !== s.id) })))}>{t('Take off the plan', 'أزلها عن المخطط')}</Button>}</Actions>
      {table && <p className="small muted">{t('A new table gets its own QR code when you save. Print it under', 'تحصل الطاولة الجديدة على رمزها عند الحفظ. اطبعه من')} <Link href="/dashboard/tables">{t('Tables and QR', 'الطاولات والرموز')}</Link>.</p>}
    </Card>
  )
}

function Many({ plan, floor, spots, onRemove, onCopy, onFloor }: Common & { spots: Spot[] }) {
  const t = useT(), put = (next: Spot[]) => plan.change(editSpots(floor.id, next.map((s) => keepIn(floor, s)))), mids = spots.map(middle)
  const mean = (k: 'x' | 'y') => mids.reduce((n, m) => n + m[k], 0) / mids.length
  const line = (k: 'x' | 'y') => { const c = mean(k); put(spots.map((s) => (k === 'x' ? { ...s, x: c - s.w / 2 } : { ...s, y: c - s.h / 2 }))) }
  const spread = (k: 'x' | 'y') => { const sorted = [...spots].sort((a, b) => middle(a)[k] - middle(b)[k]), all = sorted.map((s) => middle(s)[k]), a = all[0] ?? 0, gap = ((all.at(-1) ?? 0) - a) / (all.length - 1); put(sorted.map((s, i) => (k === 'x' ? { ...s, x: a + i * gap - s.w / 2 } : { ...s, y: a + i * gap - s.h / 2 }))) }
  return (
    <Card title={t(`${spots.length} things chosen`, `اخترت ${spots.length}`)}>
      <p className="muted">{t('Drag one of them and all move together.', 'اسحب واحدًا منها فتتحرك كلها معًا.')}</p>
      <div className="wrap"><Button onClick={() => line('y')}>{t('In one row', 'في صف واحد')}</Button><Button onClick={() => line('x')}>{t('In one column', 'في عمود واحد')}</Button>{spots.length > 2 && <><Button onClick={() => spread('x')}>{t('Same gaps across', 'مسافات متساوية أفقيًا')}</Button><Button onClick={() => spread('y')}>{t('Same gaps down', 'مسافات متساوية عموديًا')}</Button></>}</div>
      <MoveTo plan={plan} floor={floor} spots={spots} onFloor={onFloor} />
      <Actions onCopy={onCopy} onRemove={onRemove} />
    </Card>
  )
}

function FloorCard({ plan, floor, onFloor, onPick, grid }: { grid: ReactNode; plan: Plan; floor: Floor; onFloor: (id: string) => void; onPick: (ids: string[]) => void }) {
  const t = useT(), w = useWorld(), { floors, tables } = plan.draft, at = floors.findIndex((f) => f.id === floor.id), own = floor.spots.flatMap((s) => (s.tableId ? [s.tableId] : [])), busy = w.tables.filter((x) => own.includes(x.id) && x.sessionId)
  const placed = new Set(floors.flatMap((f) => f.spots.map((s) => s.tableId))), loose = tables.filter((x) => !placed.has(x.id))
  const set = (o: Partial<Floor>, key: string) => plan.change(editFloor(floor.id, (f) => { const next = { ...f, ...o }; return { ...next, spots: next.spots.map((s) => keepIn(next, s)) } }), `${key}:${floor.id}`)
  const shift = (by: number) => plan.change((d) => { const list = d.floors.filter((f) => f.id !== floor.id); list.splice(at + by, 0, floor); return { ...d, floors: list } })
  const copy = () => { const id = newId(); plan.change((d) => { const c = copies(floor.spots, d.tables), list = [...d.floors]; list.splice(at + 1, 0, { ...floor, id, name: [`${floor.name[0]} 2`, `${floor.name[1]} 2`], spots: c.spots }); return { ...d, floors: list, tables: [...d.tables, ...c.tables] } }); onFloor(id) }
  const remove = () => { const next = floors[at + 1] ?? floors[at - 1]; if (!next) return; plan.change((d) => ({ ...d, floors: d.floors.filter((f) => f.id !== floor.id), tables: d.tables.filter((x) => !own.includes(x.id)) })); onFloor(next.id) }
  const place = (id: string, seats: number) => { const s: Spot = keepIn(floor, { id: newId(), kind: 'TABLE', tableId: id, x: floor.w / 2 - 55, y: floor.h / 2 - 55, w: seats > 4 ? 190 : 110, h: seats > 4 ? 95 : 110, turn: 0 }); plan.change(editFloor(floor.id, (f) => ({ ...f, spots: [...f.spots, s] }))); onPick([s.id]) }
  return (
    <Card title={t('This floor', 'هذا الطابق')} end={floors.length > 1 && <span className="wrap"><IconButton icon="up" label={t('Earlier in the list', 'أبكر في القائمة')} disabled={!at} onClick={() => shift(-1)} /><IconButton icon="down" label={t('Later in the list', 'لاحقًا في القائمة')} disabled={at === floors.length - 1} onClick={() => shift(1)} /></span>}>
      {loose.length > 0 && <div className="note note-warn"><div className="pe-loose"><b>{t('Not on the plan yet', 'ليست على المخطط بعد')}</b><div className="wrap">{loose.map((x) => <Button key={x.id} icon="plus" onClick={() => place(x.id, x.seats)}>{t(`Table ${x.number}`, `طاولة ${x.number}`)}</Button>)}</div></div></div>}
      <div className="stack-s"><Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" value={floor.name[0]} onChange={(e) => set({ name: [e.target.value, floor.name[1]] }, 'en')} /><Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" value={floor.name[1]} onChange={(e) => set({ name: [floor.name[0], e.target.value] }, 'ar')} /></div>
      <div className="two"><NumField label={t('Width', 'العرض')} value={floor.w / 100} min={1} digits={2} suffix={t('m', 'م')} onChange={(v) => set({ w: v * 100 }, 'w')} /><NumField label={t('Depth', 'العمق')} value={floor.h / 100} min={1} digits={2} suffix={t('m', 'م')} onChange={(v) => set({ h: v * 100 }, 'h')} /></div>
      {grid}
      <div className="wrap"><Button icon="copy" onClick={copy}>{t('Copy this floor', 'انسخ الطابق')}</Button><Button tone="danger" disabled={floors.length < 2 || busy.length > 0} onClick={remove}>{t('Delete this floor', 'احذف الطابق')}</Button></div>
      {busy.length > 0 && floors.length > 1 && <p className="small muted">{t(`Guests sit at table ${busy.map((x) => x.number).join(', ')}, so this floor cannot go now.`, `يجلس ضيوف على الطاولة ${busy.map((x) => x.number).join('، ')}، فلا يمكن حذف الطابق الآن.`)}</p>}
      <details><summary className="small">{t('Keys for the computer', 'اختصارات لوحة المفاتيح')}</summary><ul className="pe-keys small muted">
        <li><kbd>Shift</kbd> + {t('click: choose several', 'نقر: اختيار عدة أشياء')}</li><li><kbd>← ↑ ↓ →</kbd> {t('move, with Shift further', 'تحريك، ومع Shift أبعد')}</li><li><kbd>R</kbd> {t('turn', 'تدوير')}</li><li><kbd>Ctrl D</kbd> {t('copy', 'نسخ')}</li><li><kbd>Del</kbd> {t('delete', 'حذف')}</li><li><kbd>Ctrl Z</kbd> {t('undo', 'تراجع')}, <kbd>Ctrl Y</kbd> {t('again', 'إعادة')}</li><li><kbd>Ctrl</kbd> + {t('wheel: closer or further', 'العجلة: تقريب أو إبعاد')}</li>
      </ul></details>
    </Card>
  )
}
