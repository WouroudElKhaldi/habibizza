'use client'
import { IngredientArt } from '@hbz/ui'
import { useState } from 'react'
import { allergensFor, halalFor, halalOf, halalShort, ingredient, lineAvailable, matches, newId, priceOf, product, removable, categories, visibleProducts, type Choice, type GroupKey, type Line, type Pick, type Product, type Text } from '@/lib/api'
import { usePick, useT, useWorld } from '@/lib/store'
import { Allergens, Button, cx, Dialog, Empty, Field, HalalMark, Money, Pizza, Search, Segmented, Stepper } from '@/ui'

export const plainPick = (p: Product): Pick => ({ productId: p.id, size: (p.variants.find((v) => v.isDefault) ?? p.variants[0])?.code ?? 'ONE', choices: [], removed: [] })

/** Product buttons. One tap adds the normal version; "Change" opens the choices. */
export function ProductGrid({ onAdd }: { onAdd: (l: Line) => void }) {
  const t = useT(), say = usePick(), w = useWorld()
  const [q, setQ] = useState(''), [cat, setCat] = useState('all'), [open, setOpen] = useState<Product | null>(null)
  const list = visibleProducts(w).filter((p) => (cat === 'all' || (cat === 'drinks' ? p.kind === 'DRINK' : p.category === cat && (cat !== 'sides' || p.kind !== 'DRINK'))) && matches(q, ...p.name))
  const add = (p: Product) => onAdd({ id: newId(), pick: plainPick(p), qty: 1 })
  return (
    <div className="stack-s">
      <Search value={q} onChange={setQ} label={t('Find a dish', 'ابحث عن طبق')} />
      <div className="scroll-row"><Segmented label={t('Category', 'الفئة')} value={cat} onChange={setCat} options={[{ value: 'all', label: t('All', 'الكل') }, ...categories.map((c) => ({ value: c.slug, label: c.slug === 'sides' ? t('Sides', 'مقبلات') : say(c.name) })), { value: 'drinks', label: t('Drinks', 'مشروبات') }]} /></div>
      {list.length ? <div className="products">
        {list.map((p) => {
          const missing = lineAvailable(w, plainPick(p)), halal = halalFor(p)
          return (
            <div key={p.id} className={cx('product', missing.length > 0 && 'is-out')}>
              <button type="button" className="product-add" disabled={missing.length > 0} onClick={() => add(p)}>
                <Pizza product={p} /><span className="label">{say(p.name)}</span>
                {missing[0] ? <span className="danger small">{t(`Out of ${missing[0][0]}`, `نفد ${missing[0][1]}`)}</span> : <Money minor={priceOf(w, plainPick(p))} />}
                {halal.status !== 'HALAL' && <HalalMark halal={halal} short />}
              </button>
              {p.base.crust && <button type="button" className="product-more" onClick={() => setOpen(p)}>{t('Change', 'تعديل')}</button>}
            </div>
          )
        })}
      </div> : <Empty icon="slice" title={t('No dish with that name.', 'لا طبق بهذا الاسم.')} />}
      {open && <PickSheet product={open} onClose={() => setOpen(null)} onDone={(l) => { onAdd(l); setOpen(null) }} />}
    </div>
  )
}

const multi: GroupKey[] = ['topping', 'cheese', 'extra']
export function PickSheet({ product: p, line, onDone, onClose }: { product: Product; line?: Line; onDone: (l: Line) => void; onClose: () => void }) {
  const t = useT(), say = usePick(), w = useWorld()
  const [pick, setPick] = useState<Pick>(line?.pick ?? plainPick(p)), [qty, setQty] = useState(line?.qty ?? 1), [note, setNote] = useState(line?.note ?? ''), [side, setSide] = useState<Choice['portion']>('WHOLE')
  const other = product(w, pick.other), patch = (x: Partial<Pick>) => setPick((v) => ({ ...v, ...x }))
  const missing = lineAvailable(w, pick)
  const single = (key: 'crust' | 'sauce') => {
    const g = p.groups.find((x) => x.key === key)
    if (!g || (key === 'sauce' && (other || p.base.split))) return null
    const now = pick[key] ?? p.base[key]
    return <fieldset key={key}><legend>{say(g.name)}</legend><div className="wrap">{g.options.map((o) => <button key={o.key} type="button" className={cx('pill', now === o.key && 'is-on')} aria-pressed={now === o.key} disabled={w.soldOut.includes(o.key)} onClick={() => patch({ [key]: o.key })}><IngredientArt id={o.key} />{say(o.name)}<Haram k={o.key} />{o.priceMinor > 0 && <Money minor={o.priceMinor} />}</button>)}</div></fieldset>
  }
  const toggle = (key: string) => setPick((v) => ({ ...v, choices: v.choices.some((c) => c.key === key) ? v.choices.filter((c) => c.key !== key) : [...v.choices, { key, portion: side, intensity: 'NORMAL' }] }))
  const change = (key: string, x: Partial<Choice>) => setPick((v) => ({ ...v, choices: v.choices.map((c) => (c.key === key ? { ...c, ...x } : c)) }))
  const sizes = p.variants.length > 1
  const amount: [Choice['intensity'], Text][] = [['LIGHT', ['Light', 'خفيف']], ['NORMAL', ['Normal', 'عادي']], ['EXTRA', ['Extra', 'مضاعف']]]
  const portion: [Choice['portion'], Text][] = [['WHOLE', ['Whole', 'كاملة']], ['LEFT', ['Left half', 'النصف الأيسر']], ['RIGHT', ['Right half', 'النصف الأيمن']]]
  return (
    <Dialog wide title={say(p.name)} onClose={onClose} footer={<><Stepper value={qty} min={1} onChange={setQty} label={t('How many', 'الكمية')} /><Button tone="primary" disabled={missing.length > 0} end={<Money minor={priceOf(w, pick) * qty} />} onClick={() => onDone({ id: line?.id ?? newId(), qty, pick, ...(line?.guestId ? { guestId: line.guestId } : {}), ...(note.trim() ? { note: note.trim() } : {}) })}>{line ? t('Save changes', 'حفظ التعديل') : t('Add to order', 'أضف إلى الطلب')}</Button></>}>
      <div className="builder">
        <div className="builder-view">
          <Pizza product={p} pick={pick} {...(other ? { other } : {})} />
          <HalalMark halal={halalFor(p, pick, other)} /><Allergens keys={allergensFor(p, pick, other)} />
          {missing.map((m) => <p key={m[0]} className="note note-warn">{t(`We just ran out of ${m[0]}.`, `نفد ${m[1]} للتو.`)}</p>)}
        </div>
        <div className="stack">
          {sizes && <fieldset><legend>{t('Size', 'الحجم')}</legend><Segmented label={t('Size', 'الحجم')} value={pick.size} onChange={(size) => patch({ size })} options={p.variants.map((v) => ({ value: v.code, label: <>{say(v.name)} <span className="num">{v.sizeLabel}</span></> }))} /></fieldset>}
          {removable(p).length > 0 && <fieldset><legend>{t('Leave out', 'بدون')}</legend><div className="wrap">{removable(p).map((k) => { const i = ingredient(k), off = pick.removed.includes(k); return <button key={k} type="button" aria-pressed={off} className={cx('pill', off && 'is-gone')} onClick={() => patch({ removed: off ? pick.removed.filter((x) => x !== k) : [...pick.removed, k] })}><IngredientArt id={k} />{off && t('No ', 'بدون ')}{say([i.name, i.nameAr])}</button> })}</div></fieldset>}
          {single('crust')}{single('sauce')}
          {p.kind === 'PIZZA' && !p.base.split && (
            <fieldset><legend>{t('Second half', 'النصف الثاني')}</legend>
              <div className="input"><select aria-label={t('Second half', 'النصف الثاني')} value={pick.other ?? ''} onChange={(e) => setPick(({ other: _old, ...v }) => (e.target.value ? { ...v, other: e.target.value } : v))}><option value="">{t('Same pizza on both halves', 'البيتزا نفسها على النصفين')}</option>{visibleProducts(w).filter((x) => x.kind === 'PIZZA' && !x.base.split && x.id !== p.id).map((x) => <option key={x.id} value={x.id}>{say(x.name)}{halalFor(x).status === 'HALAL' ? '' : ` (${say(halalShort(halalFor(x)))})`}</option>)}</select></div>
            </fieldset>
          )}
          <fieldset><legend>{t('Extras go on', 'توضع الإضافات على')}</legend><Segmented label={t('Extras go on', 'توضع الإضافات على')} value={side} onChange={setSide} options={portion.map(([value, l]) => ({ value, label: say(l) }))} /></fieldset>
          {pick.choices.length > 0 && <ul className="chosen">{pick.choices.map((c) => { const i = ingredient(c.key); return (
            <li key={c.key}><b className="label">{say([i.name, i.nameAr])}</b>
              <div className="input"><select aria-label={t('Where', 'المكان')} value={c.portion} onChange={(e) => change(c.key, { portion: e.target.value as Choice['portion'] })}>{portion.map(([v, l]) => <option key={v} value={v}>{say(l)}</option>)}</select></div>
              <div className="input"><select aria-label={t('How much', 'الكمية')} value={c.intensity} onChange={(e) => change(c.key, { intensity: e.target.value as Choice['intensity'] })}>{amount.map(([v, l]) => <option key={v} value={v}>{say(l)}</option>)}</select></div>
            </li>) })}</ul>}
          {multi.map((key) => {
            const g = p.groups.find((x) => x.key === key)
            if (!g) return null
            const n = pick.choices.filter((c) => g.options.some((o) => o.key === c.key)).length, full = n >= g.max
            const options = [...g.options].sort((a, b) => Number(p.popularExtras.includes(b.key)) - Number(p.popularExtras.includes(a.key)))
            return <fieldset key={key}><legend>{say(g.name)} <span className="small muted">{full ? t(`${g.max} is the most`, `الحد الأقصى ${g.max}`) : t(`up to ${g.max} · ${n} chosen`, `حتى ${g.max} · اخترت ${n}`)}</span></legend>
              <div className="wrap">{options.map((o) => { const on = pick.choices.some((c) => c.key === o.key); return <button key={o.key} type="button" aria-pressed={on} disabled={w.soldOut.includes(o.key) || (full && !on)} className={cx('pill', on && 'is-on')} onClick={() => toggle(o.key)}><IngredientArt id={o.key} />{say(o.name)}<Haram k={o.key} />{o.priceMinor > 0 && <Money minor={o.priceMinor} />}</button> })}</div></fieldset>
          })}
          <Field label={t('Note for the kitchen', 'ملاحظة للمطبخ')} maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
    </Dialog>
  )
}

/** The order being typed: used at the till and at a table. */
export function Draft({ lines, onChange }: { lines: Line[]; onChange: (l: Line[]) => void }) {
  const t = useT(), say = usePick(), w = useWorld(), [edit, setEdit] = useState<Line | null>(null)
  const set = (id: string, qty: number) => onChange(qty ? lines.map((l) => (l.id === id ? { ...l, qty } : l)) : lines.filter((l) => l.id !== id))
  const editing = edit && product(w, edit.pick.productId)
  return (
    <>
      <ul>{lines.map((l) => {
        const p = product(w, l.pick.productId)
        if (!p) return null
        const other = product(w, l.pick.other), h = halalFor(p, l.pick, other), name = other ? t(`Half ${p.name[0]}, half ${other.name[0]}`, `نصف ${p.name[1]} ونصف ${other.name[1]}`) : say(p.name), size = p.variants.length > 1 && p.variants.find((v) => v.code === l.pick.size)
        const extra = [...l.pick.removed.map((k) => t(`no ${ingredient(k).name}`, `بدون ${ingredient(k).nameAr}`)), ...l.pick.choices.map((c) => `+ ${say([ingredient(c.key).name, ingredient(c.key).nameAr])}`)]
        return (
          <li key={l.id} className="draft-line">
            <button type="button" className="grow" disabled={!p.base.crust} onClick={() => setEdit(l)}><b className="label">{name}</b>{size && <span className="muted"> {say(size.name)}</span>}{extra.length > 0 && <small className="muted">{extra.join(' · ')}</small>}{h.status !== 'HALAL' && <HalalMark halal={h} short />}</button>
            <Stepper value={l.qty} onChange={(v) => set(l.id, v)} label={name} /><Money minor={priceOf(w, l.pick) * l.qty} />
          </li>
        )
      })}</ul>
      {edit && editing && <PickSheet product={editing} line={edit} onClose={() => setEdit(null)} onDone={(n) => { onChange(lines.map((l) => (l.id === n.id ? n : l))); setEdit(null) }} />}
    </>
  )
}
/** Same dish with the same choices adds up instead of making a second line (BR-20). */
export function addLine(lines: Line[], l: Line): Line[] {
  const same = (a: Line) => JSON.stringify([a.pick, a.note, a.guestId]) === JSON.stringify([l.pick, l.note, l.guestId])
  return lines.some(same) ? lines.map((a) => (same(a) ? { ...a, qty: Math.min(20, a.qty + l.qty) } : a)) : [...lines, l]
}

/** Seen before it is chosen: pork and alcohol are marked on the button itself. */
function Haram({ k }: { k: string }) {
  const halal = halalOf([ingredient(k).tags])
  return halal.status === 'HALAL' ? null : <HalalMark halal={halal} short />
}
