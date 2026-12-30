'use client'
import { IngredientArt } from '@hbz/ui'
import { useState, type ReactNode } from 'react'
import { counted, results, allergensFor, buildGroups, cataloguePizzas, categories, halalFor, ingredient, ingredients, matches, newId, optionCatalog, tagsOf, type Product, type Text } from '@/lib/api'
import { toMinor } from '@/lib/format'
import { Connected } from '@/lib/connect'
import { fromServer } from '@/lib/server'
import { useCan, usePick, useSend, useT, useWorld } from '@/lib/store'
import { menuSource } from '@/office/menu-source'
import { Page } from '@/office/parts'
import { Allergens, Button, Chip, cx, Dialog, Empty, Field, HalalMark, Icon, Money, Pizza, Search, Segmented, Switch } from '@/ui'
import { halalOf } from '@/lib/api'
import { isTopping } from '@hbz/pizza'
import { Archive, PutAway } from './Archive'
import { Categories } from './Categories'
import { Choices } from './Choices'

type Tab = 'dishes' | 'categories' | 'choices' | 'archive'
export default function MenuPage() {
  const t = useT(), [tab, setTab] = useState<Tab>('dishes'), [turn, setTurn] = useState(0)
  if (!fromServer) return <Menu />
  const tabs = <Segmented label={t('Part of the menu', 'قسم من القائمة')} value={tab} onChange={setTab} options={[{ value: 'dishes', label: t('Dishes', 'الأطباق') }, { value: 'categories', label: t('Categories', 'الأقسام') }, { value: 'choices', label: t('Extras and choices', 'الإضافات والخيارات') }, { value: 'archive', label: t('Archive', 'الأرشيف') }]} />
  // Each part is read when it is opened, so a new category is there when you go back to the dishes.
  return tab === 'categories' ? <Categories tabs={tabs} /> : tab === 'choices' ? <Choices tabs={tabs} /> : tab === 'archive' ? <Archive tabs={tabs} /> : <Connected key={turn} make={menuSource}><Menu tabs={tabs} onGone={() => setTurn(turn + 1)} /></Connected>
}
function Menu({ tabs, onGone }: { tabs?: ReactNode; /** A dish was put away: read the list again. */ onGone?: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), can = useCan()
  const [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'on' | 'off' | 'haram'>('all'), [edit, setEdit] = useState<Product | null>(null), [bring, setBring] = useState(false)
  const hidden = (p: Product) => w.hidden.includes(p.id), haram = (p: Product) => halalFor(p).status !== 'HALAL', priced = (p: Product) => p.variants.every((v) => v.priceMinor > 0)
  const list = w.products.filter((p) => matches(q, ...p.name) && (show === 'all' || (show === 'on' ? !hidden(p) : show === 'off' ? hidden(p) : haram(p))))
  return (
    <Page intro={t('What you switch on here is on the phone app, the tables and the till at once.', 'ما تفعّله هنا يظهر فورًا في التطبيق والطاولات والصندوق.')} end={<><Button icon="list" onClick={() => setBring(true)}>{t('Import from the catalogue', 'استيراد من الكتالوج')}</Button><Button tone="primary" icon="plus" onClick={() => setEdit(blank())}>{t('Add a pizza', 'أضف بيتزا')}</Button></>}>
      {tabs}
      <div className="filters"><Search value={q} onChange={setQ} label={t('Find a dish', 'ابحث عن طبق')} /><Segmented label={t('Show', 'عرض')} value={show} onChange={setShow} options={[{ value: 'all', label: t('All', 'الكل') }, { value: 'on', label: t('On the menu', 'في القائمة') }, { value: 'off', label: t('Off', 'مخفية') }, { value: 'haram', label: t('Not halal', 'غير حلال') }]} /></div>
      {list.length ? <ul className="menu-list">{list.map((p) => (
        <li key={p.id} className={cx('card menu-row', hidden(p) && 'is-hidden')}>
          <button type="button" className="menu-open" onClick={() => setEdit(p)} aria-label={t(`Edit ${p.name[0]}`, `تعديل ${p.name[1]}`)}><Pizza product={p} /><span className="grow"><b className="label">{say(p.name)}</b><small className="muted">{say(categories.find((c) => c.slug === p.category)?.name ?? ['Other', 'أخرى'])} · {priced(p) ? <Money minor={Math.min(...p.variants.map((v) => v.priceMinor))} /> : t('No price yet', 'بلا سعر بعد')}{priced(p) && p.variants.length > 1 && <> – <Money minor={Math.max(...p.variants.map((v) => v.priceMinor))} /></>}</small><span className="wrap"><HalalMark halal={halalFor(p)} />{w.soldOutProducts.includes(p.id) && <Chip tone="bad">{t('Finished', 'نفد')}</Chip>}</span></span></button>
          <Switch on={!hidden(p)} label={<span className="sr">{t(`${p.name[0]} on the menu`, `${p.name[1]} في القائمة`)}</span>} onChange={(on) => on && !priced(p) ? setEdit(p) : void act({ type: 'product.show', productId: p.id, on }, on ? [`${p.name[0]} is on the menu.`, `${p.name[1]} في القائمة.`] : [`${p.name[0]} is off the menu.`, `أُخفيت ${p.name[1]}.`], () => void act({ type: 'product.show', productId: p.id, on: !on }))} />
        </li>
      ))}</ul> : <Empty icon="slice" title={w.products.length ? t('No dish fits these filters.', 'لا طبق يطابق هذه الخيارات.') : t('The menu is empty. Start from our catalogue.', 'القائمة فارغة. ابدأ من الكتالوج.')}>{w.products.length ? <Button onClick={() => { setQ(''); setShow('all') }}>{t('Clear filters', 'مسح الخيارات')}</Button> : <Button tone="dark" onClick={() => setBring(true)}>{t('Open the catalogue', 'افتح الكتالوج')}</Button>}</Empty>}
      {edit && <Editor start={edit} fresh={!w.products.some((p) => p.id === edit.id)} canPrice={can('menu.price')} onClose={() => setEdit(null)} {...(onGone ? { onGone } : {})} />}
      {bring && <Import onClose={() => setBring(false)} />}
    </Page>
  )
}

function blank(): Product {
  const id = newId(), base = { crust: 'classic-hand-tossed', sauce: 'tomato-sauce', cheese: ['mozzarella'], toppings: [] }
  const v = (code: 'S' | 'M' | 'L', name: Text, sizeLabel: string, priceMinor: number, visualScale: number) => ({ id: newId(), code, name, sizeLabel, priceMinor, visualScale, isDefault: code === 'M' })
  return { id, slug: 'new-' + id.slice(0, 8), name: ['', ''], description: ['', ''], kind: 'PIZZA', category: 'classic', region: '', base, tags: [], allergens: [], spice: 0, kcal: 0, rating: null, ratings: 0, badge: null, variants: [v('S', ['Small', 'صغير'], '10"', 1200, 0.88), v('M', ['Medium', 'وسط'], '12"', 1500, 1), v('L', ['Large', 'كبير'], '14"', 1900, 1.12)], groups: buildGroups(base), popularExtras: [] }
}

function Editor({ start, fresh, canPrice, onClose, onGone }: { start: Product; fresh: boolean; canPrice: boolean; onClose: () => void; onGone?: () => void }) {
  const t = useT(), say = usePick(), act = useSend(), [busy, setBusy] = useState(false), [p, setP] = useState(start), [prices, setPrices] = useState(start.variants.map((v) => (v.priceMinor ? (v.priceMinor / 100).toFixed(2) : ''))), [tried, setTried] = useState(false), [away, setAway] = useState(false)
  const set = (x: Partial<Product>) => setP((v) => ({ ...v, ...x }))
  const both = (k: 'name' | 'description', i: 0 | 1, v: string) => set({ [k]: i ? [p[k][0], v] : [v, p[k][1]] })
  const minor = prices.map((x) => toMinor(x)), base = (x: Partial<Product['base']>) => set({ base: { ...p.base, ...x } }), made = p.base.crust && !p.base.split
  const flip = (k: 'cheese' | 'toppings', key: string) => base({ [k]: p.base[k].includes(key) ? p.base[k].filter((x) => x !== key) : [...p.base[k], key] })
  const need = (v: string) => (tried && !v.trim() ? t('Needed in both languages', 'مطلوب باللغتين') : null)
  const save = async () => {
    setTried(true)
    if (busy || !p.name[0].trim() || !p.name[1].trim() || (canPrice && minor.some((m) => !m))) return
    const next: Product = { ...p, variants: p.variants.map((v, i) => ({ ...v, priceMinor: minor[i] ?? v.priceMinor })) }
    if (made) { next.groups = buildGroups(next.base); next.allergens = allergensFor(next); next.tags = tagsOf(next.base) }
    setBusy(true)
    const ok = await act({ type: 'product.save', product: next }, fresh ? [`${p.name[0]} added.`, `أُضيفت ${p.name[1]}.`] : [`${p.name[0]} saved.`, `حُفظت ${p.name[1]}.`])
    setBusy(false)
    if (ok) onClose()
  }
  const choice = (key: 'crust' | 'sauce') => <div className="input"><select aria-label={key} value={p.base[key]} onChange={(e) => base({ [key]: e.target.value })}>{[...new Set([p.base[key], ...optionCatalog[key].map(([k]) => k)])].map((k) => <option key={k} value={k}>{say([ingredient(k).name, ingredient(k).nameAr])}</option>)}</select></div>
  const tiles = (k: 'cheese' | 'toppings', keys: string[]) => <div className="wrap">{keys.map((key) => { const i = ingredient(key), on = p.base[k].includes(key), bad = i.tags.some((x) => x === 'contains-pork' || x === 'contains-alcohol'); return <button key={key} type="button" aria-pressed={on} className={cx('pill', on && 'is-on')} onClick={() => flip(k, key)}><IngredientArt id={key} />{bad && <Icon name="alert" size="sm" />}{say([i.name, i.nameAr])}</button> })}</div>
  if (away && onGone) return <PutAway product={start} onDone={onGone} onClose={() => setAway(false)} />
  return (
    <Dialog wide title={fresh ? t('Add a pizza', 'أضف بيتزا') : say(start.name)} onClose={onClose} footer={<>{!fresh && onGone && <Button icon="x" onClick={() => setAway(true)}>{t('Put away', 'إلى الأرشيف')}</Button>}<Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" disabled={busy} onClick={() => void save()}>{t('Save to the menu', 'احفظ في القائمة')}</Button></>}>
      <div className="builder">
        <div className="builder-view"><Pizza product={p} /><HalalMark halal={halalFor(p)} /><Allergens keys={allergensFor(p)} /></div>
        <div className="stack">
          <div className="two"><Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" value={p.name[0]} onChange={(e) => both('name', 0, e.target.value)} error={need(p.name[0])} /><Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" value={p.name[1]} onChange={(e) => both('name', 1, e.target.value)} error={need(p.name[1])} /></div>
          <Field label={t('Description in English', 'الوصف بالإنجليزية')} dir="ltr" value={p.description[0]} onChange={(e) => both('description', 0, e.target.value)} /><Field label={t('Description in Arabic', 'الوصف بالعربية')} dir="rtl" value={p.description[1]} onChange={(e) => both('description', 1, e.target.value)} />
          <fieldset><legend>{t('Prices', 'الأسعار')}</legend><div className="prices">{p.variants.map((v, i) => <Field key={v.id} label={`${say(v.name)} ${v.sizeLabel ?? ''}`} suffix="$" inputMode="decimal" dir="ltr" disabled={!canPrice} value={prices[i] ?? ''} onChange={(e) => setPrices(prices.map((x, j) => (j === i ? e.target.value : x)))} error={minor[i] || !canPrice || (!tried && !prices[i]) ? null : t('Type a price', 'أدخل سعرًا')} />)}</div>{!canPrice && <p className="field-hint">{fresh ? t('Saved switched off until a manager sets the price.', 'تُحفظ مخفية حتى يحدد المدير السعر.') : t('Only a manager changes prices.', 'المدير فقط يغيّر الأسعار.')}</p>}</fieldset>
          <fieldset><legend>{t('Category', 'القسم')}</legend><Segmented label={t('Category', 'القسم')} value={p.category} onChange={(category) => set({ category })} options={categories.map((c) => ({ value: c.slug, label: say(c.name) }))} /></fieldset>
          {made && <><div className="two"><fieldset><legend>{t('Crust', 'العجينة')}</legend>{choice('crust')}</fieldset><fieldset><legend>{t('Sauce', 'الصلصة')}</legend>{choice('sauce')}</fieldset></div>
            <fieldset><legend>{t('Cheese', 'الجبنة')}</legend>{tiles('cheese', [...new Set([...p.base.cheese, ...optionCatalog.cheese.map(([k]) => k)])])}</fieldset>
            <fieldset><legend>{t('On top', 'فوقها')}</legend>{tiles('toppings', [...new Set([...p.base.toppings, ...optionCatalog.topping.map(([k]) => k), ...optionCatalog.extra.map(([k]) => k)])].filter((k) => ingredients.has(k) && isTopping(k)))}</fieldset></>}
          <fieldset><legend>{t('How spicy', 'مدى الحِدّة')}</legend><Segmented label={t('How spicy', 'مدى الحِدّة')} value={p.spice} onChange={(spice) => set({ spice })} options={[0, 1, 2, 3].map((value) => ({ value, label: value ? <span className="row spice">{Array.from({ length: value }, (_, i) => <Icon key={i} name="flame" size="sm" />)}<span className="sr">{value}</span></span> : t('Not', 'لا') }))} /></fieldset>
        </div>
      </div>
    </Dialog>
  )
}

function Import({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), [busy, setBusy] = useState(false), [q, setQ] = useState(''), [chosen, setChosen] = useState<string[]>([]), [only, setOnly] = useState(false), [more, setMore] = useState(60)
  const have = new Set(w.products.map((p) => p.name[0]))
  const halal = (p: (typeof cataloguePizzas)[number]) => halalOf([p.tags, ...[p.sauce, ...p.toppings].map((k) => ingredients.get(k)?.tags ?? [])])
  const list = cataloguePizzas.filter((p) => !have.has(p.name) && matches(q, p.name, p.nameAr, p.region) && (!only || halal(p).status === 'HALAL'))
  return (
    <Dialog wide title={t('Our pizza catalogue', 'كتالوج البيتزا')} sub={t(`${cataloguePizzas.length} recipes. They arrive switched off, so you can set prices first.`, `${cataloguePizzas.length} وصفة. تصل مخفية لتحدد أسعارها أولًا.`)} onClose={onClose}
      footer={<Button tone="primary" disabled={busy || !chosen.length} onClick={async () => { setBusy(true); const ok = await act({ type: 'catalogue.import', names: chosen }, [`${chosen.length} ${chosen.length === 1 ? 'pizza' : 'pizzas'} added, switched off.`, `أُضيف ${counted(chosen.length, ['نوع واحد', 'نوعان', 'أنواع', 'نوعًا'])} من البيتزا، مخفية.`]); setBusy(false); if (ok) onClose() }}>{chosen.length ? t(`Add ${chosen.length} to the menu`, `أضف ${chosen.length} إلى القائمة`) : t('Choose some pizzas', 'اختر بعض البيتزا')}</Button>}>
      <div className="filters"><Search value={q} onChange={(v) => { setQ(v); setMore(60) }} label={t('Name or country', 'الاسم أو البلد')} /><Switch on={only} onChange={setOnly} label={t('Halal only', 'حلال فقط')} /></div>
      <p className="small muted" aria-live="polite">{t(`${list.length} found`, counted(list.length, results))}</p>
      <ul className="import">{list.slice(0, more).map((p) => { const on = chosen.includes(p.name); return <li key={p.name}><label className={cx('person', on && 'is-on')}><input type="checkbox" checked={on} onChange={() => setChosen(on ? chosen.filter((x) => x !== p.name) : [...chosen, p.name])} /><span><b>{say([p.name, p.nameAr])}</b><small>{p.region}</small><HalalMark halal={halal(p)} short /></span></label></li> })}</ul>
      {list.length > more && <Button onClick={() => setMore(more + 60)}>{t('Show more', 'المزيد')}</Button>}
      {!list.length && <Empty icon="search" title={t('No pizza with that name.', 'لا بيتزا بهذا الاسم.')} />}
    </Dialog>
  )
}
