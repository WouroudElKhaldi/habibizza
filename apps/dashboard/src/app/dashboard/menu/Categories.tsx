'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { Schemas } from '@hbz/contracts'
import { categoryIcons, type Text } from '@/lib/api'
import { refusal } from '@/lib/connect'
import { staffApi as api } from '@/lib/staff'
import { useBusy, usePick, useT } from '@/lib/store'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { useList } from '@/office/use-list'
import { Button, Chip, cx, Dialog, Field, IconButton, Segmented, Switch } from '@/ui'
import { toast } from '@/ui/toast'

type Category = Schemas['StaffCategoryList']['items'][number]
const icons: Record<(typeof categoryIcons)[number], Text> = { cedar: ['Cedar', 'أرزة'], slice: ['Slice', 'شريحة'], flame: ['Flame', 'لهب'], leaf: ['Leaf', 'ورقة'], heart: ['Heart', 'قلب'], cup: ['Cup', 'كوب'] }
const nameOf = (c: Category): Text => [c.name, c.nameAr ?? c.name]
const input = (c: Category): Schemas['CategoryInput'] => ({ name: c.name, ...(c.nameAr ? { nameAr: c.nameAr } : {}), ...(c.iconKey ? { iconKey: c.iconKey } : {}) })

/** The groups that guests browse by. */
export function Categories({ tabs }: { tabs: ReactNode }) {
  const t = useT(), say = usePick(), [busy, run] = useBusy(), [edit, setEdit] = useState<Category | 'new'>(), list = useList<Category>((_, signal) => api.get('/staff/categories', { signal })), all = list.items ?? []
  const send = async (work: () => Promise<unknown>, done?: Text) => { try { await work() } catch (e) { toast({ text: refusal(e), tone: 'bad' }); await list.again(); return false } await list.again(); if (done) toast({ text: done, tone: 'good' }); return true }
  const patch = (c: Category, x: Partial<Schemas['CategoryInput']>) => api.patch('/staff/categories/{id}', { path: { id: c.id }, body: { ...input(c), ...x } })
  /** Everybody gets the number of its place: two may have had the same one. */
  const up = (i: number) => send(async () => { const next = [...all], [c] = next.splice(i, 1); if (c) next.splice(i - 1, 0, c); for (const [n, x] of next.entries()) if (x.sortOrder !== n) await patch(x, { sortOrder: n }) })
  return (
    <Page intro={t('Guests browse the menu by these groups, in this order.', 'يتصفح الضيوف القائمة حسب هذه الأقسام وبهذا الترتيب.')} end={<Button tone="primary" icon="plus" onClick={() => setEdit('new')}>{t('Add a category', 'أضف قسمًا')}</Button>}>
      {tabs}
      <ListState list={list} icon="list" none={t('No category yet.', 'لا أقسام بعد.')}><ol className="menu-list">{all.map((c, i) => (
        <li key={c.id} className={cx('card menu-row', !c.isActive && 'is-hidden')}>
          <button type="button" className="menu-open" onClick={() => setEdit(c)} aria-label={t(`Edit ${nameOf(c)[0]}`, `تعديل ${nameOf(c)[1]}`)}><span className="grow"><b className="label">{say(nameOf(c))}</b><small className="muted">{c.nameAr ? <bdi>{say([c.nameAr, c.name])}</bdi> : t('No Arabic name yet', 'بلا اسم عربي بعد')}</small></span>{!c.isActive && <Chip>{t('Hidden', 'مخفي')}</Chip>}</button>
          <IconButton icon="up" label={t(`Move ${nameOf(c)[0]} up`, `ارفع ${nameOf(c)[1]}`)} disabled={!i || busy} onClick={() => run(() => up(i))} />
        </li>))}</ol></ListState>
      {edit && <Editor start={edit === 'new' ? undefined : edit} onClose={() => setEdit(undefined)} onSave={(b, name) => send(() => (edit === 'new' ? api.post('/staff/categories', { body: b }) : patch(edit, b)), edit === 'new' ? [`${name[0]} is added. Now put dishes in it.`, `أُضيف قسم ${name[1]}. ضع فيه أطباقًا الآن.`] : [`${name[0]} is saved.`, `حُفظ قسم ${name[1]}.`])} />}
    </Page>
  )
}

function Editor({ start, onSave, onClose }: { start: Category | undefined; onSave: (b: Schemas['CategoryInput'], name: Text) => Promise<boolean>; onClose: () => void }) {
  const t = useT(), say = usePick(), [busy, run] = useBusy(), [en, setEn] = useState(start?.name ?? ''), [ar, setAr] = useState(start?.nameAr ?? ''), [icon, setIcon] = useState(start?.iconKey ?? 'slice'), [active, setActive] = useState(start?.isActive ?? true)
  const save = (e: FormEvent) => { e.preventDefault(); const name: Text = [en.trim(), ar.trim()]; if (name[0] && name[1]) run(async () => { if (await onSave({ name: name[0], nameAr: name[1], iconKey: icon, isActive: active }, name)) onClose() }) }
  return (
    <Dialog title={start ? say(nameOf(start)) : t('Add a category', 'أضف قسمًا')} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" type="submit" form="category" disabled={busy || !en.trim() || !ar.trim()}>{t('Save', 'حفظ')}</Button></>}>
      <form id="category" onSubmit={save} className="stack">
        <Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" maxLength={60} value={en} onChange={(e) => setEn(e.target.value)} />
        <Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" maxLength={80} value={ar} onChange={(e) => setAr(e.target.value)} />
        <fieldset><legend>{t('Picture in the app', 'الرمز في التطبيق')}</legend><Segmented label={t('Picture in the app', 'الرمز في التطبيق')} value={icon} onChange={setIcon} options={categoryIcons.map((value) => ({ value, label: say(icons[value]) }))} /></fieldset>
        <Switch on={active} onChange={setActive} label={t('Show it to guests', 'أظهره للضيوف')} hint={t('Hidden: guests do not see this group. Its dishes stay on sale and are found by searching.', 'عند الإخفاء: لا يرى الضيوف هذا القسم. تبقى أطباقه للبيع ويجدونها بالبحث.')} />
      </form>
    </Dialog>
  )
}
