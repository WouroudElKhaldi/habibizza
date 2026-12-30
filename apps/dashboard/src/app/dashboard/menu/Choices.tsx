'use client'
import { IngredientArt } from '@hbz/ui'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { matches, type Text } from '@/lib/api'
import { refusal } from '@/lib/connect'
import { toMinor } from '@/lib/format'
import { staffApi as api } from '@/lib/staff'
import { useBusy, useCan, usePick, useT, useWorld } from '@/lib/store'
import { fits, moved, optionInputs, type Option } from '@/office/choices'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { useList } from '@/office/use-list'
import { Button, Dialog, Empty, Field, Icon, IconButton, Money, Search, Segmented } from '@/ui'
import { toast } from '@/ui/toast'

type Group = Schemas['OptionGroup']
type Ingredient = Schemas['Ingredient']
const nameOf = (o: { name: string; nameAr: string | null }): Text => [o.name, o.nameAr ?? o.name]
const notHalal = (tags: string[]) => tags.some((x) => x === 'contains-pork' || x === 'contains-alcohol')
const why = (e: unknown): Text => (e instanceof ApiError && Array.isArray(e.details?.['fields']) && (e.details['fields'] as { rule: string }[]).some((f) => f.rule === 'limits') ? ['Some dishes ask for more choices than would be left. Keep this one, or change those dishes first.', 'بعض الأطباق تتطلب خيارات أكثر مما سيبقى. أبقِ هذا الخيار أو عدّل تلك الأطباق أولًا.'] : refusal(e))

/** What guests may change on a pizza, and what each choice costs. One list for all dishes. */
export function Choices({ tabs }: { tabs: ReactNode }) {
  const t = useT(), say = usePick(), can = useCan(), [busy, run] = useBusy(), [id, setId] = useState<string>(), [edit, setEdit] = useState<Option | 'new'>(), [rename, setRename] = useState(false), [q, setQ] = useState('')
  const list = useList<Group>((_, signal) => api.get('/staff/option-groups', { signal })), group = list.items?.find((g) => g.id === id) ?? list.items?.[0], options = group?.options ?? []
  /** Works on what the server has now, so that two people who change different choices do not undo each other. */
  const send = async (change: (now: Option[]) => Schemas['OptionInput'][], done?: Text, name?: Text) => {
    try {
      const g = (await api.get('/staff/option-groups')).items.find((x) => x.id === group?.id)
      if (!g) throw new ApiError('NOT_FOUND', 404, 'Not in the list')
      await api.patch('/staff/option-groups/{id}', { path: { id: g.id }, body: { ...(name ? { name: name[0], nameAr: name[1] } : { name: g.name, ...(g.nameAr ? { nameAr: g.nameAr } : {}) }), display: g.display, options: change(g.options) } })
    } catch (e) { toast({ text: why(e), tone: 'bad' }); await list.again(); return false }
    await list.again()
    if (done) toast({ text: done, tone: 'good' })
    return true
  }
  const shown = options.filter((o) => matches(q, ...nameOf(o)))
  return (
    <Page intro={t('What guests can change on a dish, and what it adds to the price. A change counts for new orders only.', 'ما يمكن للضيوف تغييره في الطبق وما يضيفه إلى السعر. يسري التغيير على الطلبات الجديدة فقط.')} end={group && <><Button icon="edit" onClick={() => setRename(true)}>{t('Rename this group', 'أعد تسمية المجموعة')}</Button><Button tone="primary" icon="plus" disabled={options.length >= 80} onClick={() => setEdit('new')}>{t('Add a choice', 'أضف خيارًا')}</Button></>}>
      {tabs}
      <ListState list={list} icon="list" none={t('No choices yet.', 'لا خيارات بعد.')}>{group && <>
        <div className="filters"><Segmented label={t('Kind of choice', 'نوع الخيار')} value={group.id} onChange={(x) => { setId(x); setQ('') }} options={(list.items ?? []).map((g) => ({ value: g.id, label: say(nameOf(g)), count: g.options.length }))} />{options.length > 8 && <Search value={q} onChange={setQ} label={t('Find a choice', 'ابحث عن خيار')} />}</div>
        {shown.length ? <ol className="menu-list">{shown.map((o) => { const i = options.indexOf(o), name = nameOf(o); return (
          <li key={o.id} className="card menu-row">
            <button type="button" className="menu-open" onClick={() => setEdit(o)} aria-label={t(`Edit ${name[0]}`, `تعديل ${name[1]}`)}>{o.ingredientKey && <IngredientArt id={o.ingredientKey} />}<span className="grow"><b className="label">{notHalal(o.dietaryTags) && <Icon name="alert" size="sm" />}{say(name)}</b><small className="muted">{o.priceDeltaMinor ? <Money minor={o.priceDeltaMinor} /> : t('No extra cost', 'بلا كلفة إضافية')}{!o.isAvailable && <> · {t('ran out', 'نفد')}</>}</small></span></button>
            {!q && <IconButton icon="up" label={t(`Move ${name[0]} up`, `ارفع ${name[1]}`)} disabled={!i || busy} onClick={() => run(() => send((now) => optionInputs(moved(now, o.id))))} />}
          </li>) })}</ol> : <Empty icon="search" title={options.length ? t('No choice with that name.', 'لا خيار بهذا الاسم.') : t('Nothing to choose here yet.', 'لا شيء للاختيار هنا بعد.')} />}
        {rename && <Rename group={group} onClose={() => setRename(false)} onSave={(name) => send(optionInputs, ['The name is saved.', 'حُفظ الاسم.'], name)} />}
        {edit && <Editor group={group} start={edit === 'new' ? undefined : edit} mayPrice={can('menu.price')} onClose={() => setEdit(undefined)} onSend={send} />}
      </>}</ListState>
    </Page>
  )
}

function Rename({ group, onSave, onClose }: { group: Group; onSave: (name: Text) => Promise<boolean>; onClose: () => void }) {
  const t = useT(), say = usePick(), [busy, run] = useBusy(), [en, setEn] = useState(group.name), [ar, setAr] = useState(group.nameAr ?? ''), name: Text = [en.trim(), ar.trim()], ok = !!name[0] && !!name[1]
  return (
    <Dialog title={say(nameOf(group))} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" type="submit" form="group" disabled={busy || !ok}>{t('Save', 'حفظ')}</Button></>}>
      <form id="group" className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) run(async () => { if (await onSave(name)) onClose() }) }}>
        <Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" maxLength={60} value={en} onChange={(e) => setEn(e.target.value)} />
        <Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" maxLength={80} value={ar} onChange={(e) => setAr(e.target.value)} hint={t('Guests read it above the choices of a dish.', 'يقرؤه الضيوف فوق خيارات الطبق.')} />
      </form>
    </Dialog>
  )
}

function Editor({ group, start, mayPrice, onSend, onClose }: { group: Group; start: Option | undefined; mayPrice: boolean; onSend: (change: (now: Option[]) => Schemas['OptionInput'][], done: Text) => Promise<boolean>; onClose: () => void }) {
  const t = useT(), say = usePick(), { branch } = useWorld(), [busy, run] = useBusy(), [en, setEn] = useState(start?.name ?? ''), [ar, setAr] = useState(start?.nameAr ?? ''), [price, setPrice] = useState(((start?.priceDeltaMinor ?? 0) / 100).toFixed(2)), [chosen, setChosen] = useState<Ingredient>(), [sure, setSure] = useState(false)
  // Without the ingredient nobody could tell whether it is halal, whether it ran out, or how to draw it.
  const stock = useList<Ingredient>(async (_, signal) => (start ? { items: [] } : api.get('/staff/ingredients', { query: { branchId: (await api.get('/staff/me', { signal })).branchIds[0] ?? branch }, signal })))
  const free = (stock.items ?? []).filter((i) => fits(group.key, i.kind) && !group.options.some((o) => o.ingredientKey === i.key)).map((i) => ({ i, name: say(nameOf(i)) })).sort((a, b) => a.name.localeCompare(b.name))
  const minor = toMinor(price), name: Text = [en.trim(), ar.trim()], ok = !!name[0] && !!name[1] && minor !== null && (!!start || !!chosen)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    const mine = { name: name[0], nameAr: name[1], priceDeltaMinor: minor }
    run(async () => { if (await onSend((now) => (start ? optionInputs(now).map((o) => (o.id === start.id ? { ...o, ...mine } : o)) : [...optionInputs(now), { ...mine, ...(chosen ? { ingredientId: chosen.id } : {}) }]), start ? [`${name[0]} is saved.`, `حُفظ ${name[1]}.`] : [`${name[0]} is added.`, `أُضيف ${name[1]}.`])) onClose() })
  }
  const remove = () => run(async () => { if (start && await onSend((now) => optionInputs(now.filter((o) => o.id !== start.id)), [`${name[0]} is no longer a choice.`, `لم يعد ${name[1]} خيارًا.`])) onClose() })
  return (
    <Dialog title={start ? say(nameOf(start)) : t(`Add to ${group.name}`, `أضف إلى ${group.nameAr ?? group.name}`)} onClose={onClose} footer={sure ? <><Button onClick={() => setSure(false)}>{t('Keep it', 'إبقاء')}</Button><Button tone="danger" disabled={busy} onClick={remove}>{t('Remove it from every dish', 'احذفه من كل الأطباق')}</Button></> : <>{start && <Button icon="x" onClick={() => setSure(true)}>{t('Remove', 'احذف')}</Button>}<Button tone="primary" type="submit" form="choice" disabled={busy || !ok}>{t('Save', 'حفظ')}</Button></>}>
      <form id="choice" onSubmit={save} className="stack">
        {sure && <p className="effect"><Icon name="alert" />{t('Guests can no longer choose it on any dish. Old orders keep it. This cannot be undone.', 'لن يتمكن الضيوف من اختياره في أي طبق. تحتفظ به الطلبات القديمة. لا يمكن التراجع عن ذلك.')}</p>}
        {!start && (stock.failed && !stock.items ? <p className="note note-warn"><Icon name="alert" />{say(stock.failed)}</p> : <div className="field"><label htmlFor="ingredient">{t('Ingredient', 'المكوّن')}</label><div className="input"><select id="ingredient" value={chosen?.id ?? ''} onChange={(e) => { const i = free.find((x) => x.i.id === e.target.value)?.i; setChosen(i); if (i) { setEn(i.name); setAr(i.nameAr ?? '') } }}><option value="">{!stock.items ? t('Loading', 'جارٍ التحميل') : free.length ? t('Choose', 'اختر') : t('All of them are already here', 'كلها موجودة هنا')}</option>{free.map(({ i, name: n }) => <option key={i.id} value={i.id}>{n}{notHalal(i.dietaryTags) ? ` (${t('not halal', 'غير حلال')})` : ''}</option>)}</select></div></div>)}
        <Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" maxLength={60} value={en} onChange={(e) => setEn(e.target.value)} />
        <Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" maxLength={80} value={ar} onChange={(e) => setAr(e.target.value)} />
        <Field label={t('Adds to the price', 'يضيف إلى السعر')} dir="ltr" inputMode="decimal" suffix="$" disabled={!mayPrice} value={price} error={minor === null ? t('Type an amount', 'أدخل مبلغًا') : null} hint={mayPrice ? t('0 when it costs nothing extra.', '0 إن لم يكلف شيئًا إضافيًا.') : t('Only somebody who may set prices changes this.', 'يغيّره فقط من يملك صلاحية الأسعار.')} onChange={(e) => setPrice(e.target.value)} />
      </form>
    </Dialog>
  )
}
