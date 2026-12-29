'use client'
import { roleName } from '@/lib/roles'
import { useState } from 'react'
import { isOwner, matches, newId, permissionList, type Staff as Person } from '@/lib/api'
import { counted, dayClock, people } from '@/lib/format'
import { useAct, useCan, useLang, useMe, useNow, usePick, useT, useWorld } from '@/lib/store'
import { Page } from '@/office/parts'
import { Avatar, Button, Card, Chip, cx, Dialog, Empty, Field, IconButton, Search, Segmented } from '@/ui'

export default function Staff() {
  const t = useT(), [lang] = useLang(), w = useWorld(), now = useNow(), me = useMe(), working = w.staff.filter((s) => s.onShift && s.status === 'ACTIVE').length, [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'on' | 'off'>('all'), [edit, setEdit] = useState<Person | null>(null)
  const list = w.staff.filter((s) => matches(q, s.name, s.title, s.email) && (show === 'all' || (show === 'on' ? s.onShift && s.status === 'ACTIVE' : s.status === 'SUSPENDED')))
  return (
    <Page intro={t(working === 1 ? '1 person is working now.' : `${working} people are working now.`, working ? `في الدوام الآن: ${counted(working, people)}.` : 'لا أحد في الدوام الآن.')} end={<Button tone="primary" icon="plus" onClick={() => setEdit({ id: newId(), name: '', email: '', title: '', status: 'ACTIVE', roleIds: [], overrides: [], onShift: false })}>{t('Add a person', 'أضف شخصًا')}</Button>}>
      <div className="filters"><Search value={q} onChange={setQ} label={t('Find a person', 'ابحث عن شخص')} /><Segmented label={t('Show', 'عرض')} value={show} onChange={setShow} options={[{ value: 'all', label: t('All', 'الكل') }, { value: 'on', label: t('On shift', 'في الدوام') }, { value: 'off', label: t('Suspended', 'موقوفون') }]} /></div>
      <Card>{list.length ? <div className="table-wrap"><table><thead><tr><th>{t('Name', 'الاسم')}</th><th>{t('Role', 'الدور')}</th><th>{t('Now', 'الآن')}</th><th>{t('Exceptions', 'استثناءات')}</th><th /></tr></thead><tbody>{list.map((s) => { const special = s.overrides.filter((o) => !o.until || o.until > now).length; return (
        <tr key={s.id}><td><span className="row"><Avatar name={s.name} /><span><b className="label">{s.name}</b><br /><small className="muted" dir="ltr">{s.email}</small></span></span></td><td>{w.roles.filter((r) => s.roleIds.includes(r.id)).map((r) => roleName(r, lang)).join(', ') || <span className="danger">{t('none', 'لا يوجد')}</span>}</td><td>{s.status === 'SUSPENDED' ? <Chip tone="bad">{t('Suspended', 'موقوف')}</Chip> : s.onShift ? <Chip tone="good">{t('On shift', 'في الدوام')}</Chip> : <Chip>{t('Off', 'خارج الدوام')}</Chip>}</td><td>{special ? <Chip tone="info">{special}</Chip> : <span className="muted">–</span>}</td><td className="end">{isOwner(w, s) && s.id !== me?.id ? <Chip icon="lock">{t('Only the owner', 'المالك فقط')}</Chip> : <Button small onClick={() => setEdit(s)}>{t('Edit', 'تعديل')}</Button>}</td></tr>) })}</tbody></table></div> : <Empty icon="people" title={t('Nobody fits this search.', 'لا أحد يطابق البحث.')} />}</Card>
      {edit && <Editor start={edit} onClose={() => setEdit(null)} />}
    </Page>
  )
}

function Editor({ start, onClose }: { start: Person; onClose: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), act = useAct(), can = useCan(), [lang] = useLang(), [s, setS] = useState(start), [perm, setPerm] = useState(permissionList[0]?.key ?? ''), [effect, setEffect] = useState<'ALLOW' | 'DENY'>('ALLOW'), [until, setUntil] = useState('')
  const fresh = !w.staff.some((x) => x.id === s.id), top = isOwner(w, start), roles = w.roles.filter((r) => r.key !== 'owner'), access = can('roles.manage'), mail = /^\S+@\S+\.\S+$/.test(s.email), set = (x: Partial<Person>) => setS({ ...s, ...x })
  return (
    <Dialog wide title={fresh ? t('Add a person', 'أضف شخصًا') : start.name} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" disabled={!s.name.trim() || !mail || !s.roleIds.length} onClick={() => { if (act({ type: 'staff.save', staff: s }, [`${s.name} saved.`, `حُفظ ${s.name}.`])) onClose() }}>{t('Save', 'حفظ')}</Button></>}>
      <div className="two"><Field label={t('Name', 'الاسم')} value={s.name} onChange={(e) => set({ name: e.target.value })} /><Field label={t('Job title', 'المسمى الوظيفي')} value={s.title} onChange={(e) => set({ title: e.target.value })} /></div>
      <Field label={t('Email', 'البريد الإلكتروني')} type="email" dir="ltr" value={s.email} onChange={(e) => set({ email: e.target.value })} error={s.email && !mail ? t('This email is not complete.', 'البريد غير مكتمل.') : null} hint={t('Sign-in codes go here.', 'تصل رموز الدخول إلى هنا.')} />
      {top && <p className="note">{t('You are the owner. You may do everything, and nobody can change that.', 'أنت المالك. يمكنك فعل كل شيء، ولا يستطيع أحد تغيير ذلك.')}</p>}
      {!top && <fieldset><legend>{t('Role', 'الدور')}</legend><div className="wrap">{roles.map((r) => { const on = s.roleIds.includes(r.id); return <button key={r.id} type="button" aria-pressed={on} disabled={!access && !fresh} className={cx('pill', on && 'is-on')} onClick={() => set({ roleIds: on ? s.roleIds.filter((x) => x !== r.id) : [...s.roleIds, r.id] })}>{roleName(r, lang)}</button> })}</div>{!access && !fresh && <p className="field-hint">{t('Only someone who manages roles can change this.', 'فقط من يدير الأدوار يمكنه تغيير هذا.')}</p>}</fieldset>}
      {access && !top && <fieldset><legend>{t('Exceptions for this person', 'استثناءات لهذا الشخص')}</legend>
        <ul>{s.overrides.map((o, i) => <li key={i} className="dish-row"><Chip tone={o.effect === 'ALLOW' ? 'good' : 'bad'}>{o.effect === 'ALLOW' ? t('May', 'يُسمح') : t('May not', 'لا يُسمح')}</Chip><span className="grow">{say(permissionList.find((p) => p.key === o.permission)?.label ?? [o.permission, o.permission])}<br /><small className="muted">{o.until ? t(`until ${dayClock(o.until, lang)}`, `حتى ${dayClock(o.until, lang)}`) : t('no end date', 'بلا تاريخ انتهاء')}</small></span><IconButton icon="x" label={t('Remove', 'إزالة')} onClick={() => set({ overrides: s.overrides.filter((_, j) => j !== i) })} /></li>)}</ul>
        <div className="exception"><Segmented label={t('Effect', 'الأثر')} value={effect} onChange={setEffect} options={[{ value: 'ALLOW', label: t('May', 'يُسمح') }, { value: 'DENY', label: t('May not', 'لا يُسمح') }]} /><div className="input"><select aria-label={t('Permission', 'الصلاحية')} value={perm} onChange={(e) => setPerm(e.target.value)}>{permissionList.map((p) => <option key={p.key} value={p.key}>{say(p.label)}</option>)}</select></div><Field label={t('Last day (optional)', 'آخر يوم (اختياري)')} type="date" value={until} onChange={(e) => setUntil(e.target.value)} /><Button onClick={() => { set({ overrides: [...s.overrides.filter((o) => o.permission !== perm), { permission: perm, effect, ...(until ? { until: new Date(until + 'T23:59:59').getTime() } : {}) }] }); setUntil('') }}>{t('Add exception', 'أضف استثناء')}</Button></div>
      </fieldset>}
      {!fresh && !top && <fieldset><legend>{t('Access', 'الدخول')}</legend><Segmented label={t('Access', 'الدخول')} value={s.status} onChange={(status) => set({ status, ...(status === 'SUSPENDED' ? { onShift: false } : {}) })} options={[{ value: 'ACTIVE', label: t('Active', 'فعّال') }, { value: 'SUSPENDED', label: t('Suspended', 'موقوف') }]} />{s.status === 'SUSPENDED' && <p className="field-hint">{t(`${s.name} is signed out everywhere and cannot come back in.`, `سيُسجَّل خروج ${s.name} من كل مكان ولن يتمكن من الدخول.`)}</p>}</fieldset>}
    </Dialog>
  )
}
