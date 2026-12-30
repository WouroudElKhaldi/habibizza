'use client'
import { roleName } from '@/lib/roles'
import { useState } from 'react'
import { newId, permissionList, type Role, type ScreenKey, type Text } from '@/lib/api'
import { useLang, useMine, usePick, useSend, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { peopleSource } from '@/office/people-source'
import { pages } from '@/shell/nav'
import { Page } from '@/office/parts'
import { Avatar, Button, Card, Chip, cx, Dialog, Field, Icon, Switch } from '@/ui'
import { counted, people } from '@/lib/format'

const homes: [ScreenKey, Text][] = [['ADMIN', ['Overview', 'نظرة عامة']], ['CASHIER', ['Till', 'الصندوق']], ['WAITER', ['Tables', 'الطاولات']], ['KITCHEN', ['Kitchen', 'المطبخ']], ['ORDER_BOARD', ['Online orders', 'طلبات الإنترنت']], ['RIDER', ['Deliveries', 'التوصيل']]]
export default function RolesPage() { return <Connected make={peopleSource}><Roles /></Connected> }
function Roles() {
  const t = useT(), [lang] = useLang(), w = useWorld(), [id, setId] = useState(w.roles.find((r) => r.key === 'waiter')?.id ?? w.roles[0]?.id ?? ''), [draft, setDraft] = useState<Role | null>(null)
  // The server gives a new role its own id. It is the last one.
  const saved = w.roles.find((r) => r.id === id) ?? (draft ? undefined : w.roles.at(-1)), role = draft ?? saved
  const count = (r: Role) => r.members ?? w.staff.filter((s) => s.roleIds.includes(r.id)).length
  const blank = (): Role => ({ id: newId(), key: 'custom-' + newId().slice(0, 8), name: t('New role', 'دور جديد'), home: 'WAITER', permissions: ['shifts.own'], system: false })
  return (
    <Page intro={t('Switches really hide pages and buttons, in every window, the moment you save.', 'المفاتيح تخفي الصفحات والأزرار فعليًا في كل النوافذ فور الحفظ.')} end={<Button icon="plus" onClick={() => { const r = blank(); setId(r.id); setDraft(r) }}>{t('New role', 'دور جديد')}</Button>}>
      <div className="access">
        <div className="role-list">{[...w.roles, ...(draft && !saved ? [draft] : [])].map((r) => <button key={r.id} type="button" className={cx('person', r.id === role?.id && 'is-on')} aria-pressed={r.id === role?.id} onClick={() => { setId(r.id); setDraft(null) }}><Icon name="key" /><span><b>{roleName(r, lang)}</b><small>{t(count(r) === 1 ? '1 person' : `${count(r)} people`, counted(count(r), people))} · {t(`${r.permissions.length} permissions`, counted(r.permissions.length, ['صلاحية واحدة', 'صلاحيتان', 'صلاحيات', 'صلاحية']))}</small></span></button>)}</div>
        {role && <Editor key={role.id} role={role} {...(saved ? { saved } : {})} onChange={setDraft} onDone={() => setDraft(null)} onDeleted={() => { setDraft(null); setId(w.roles[0]?.id ?? '') }} />}
      </div>
    </Page>
  )
}

function Editor({ role, saved, onChange, onDone, onDeleted }: { role: Role; saved?: Role; onChange: (r: Role) => void; onDone: () => void; onDeleted: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), [busy, setBusy] = useState(false), mine = useMine(), [drop, setDrop] = useState(false)
  const before = saved?.permissions ?? [], added = role.permissions.filter((p) => !before.includes(p)), gone = before.filter((p) => !role.permissions.includes(p)), dirty = !saved || added.length + gone.length > 0 || role.name !== saved.name || role.home !== saved.home
  const holders = w.staff.filter((s) => s.roleIds.includes(role.id)), n = Math.max(saved?.members ?? 0, holders.length), label = (k: string) => say(permissionList.find((p) => p.key === k)?.label ?? [k, k])
  const groups = [...new Map(permissionList.map((p) => [p.group[0], p.group])).values()], sees = pages.filter((p) => p.needs.some((n) => role.permissions.includes(n)))
  const flip = (k: string, on: boolean) => onChange({ ...role, permissions: on ? [...role.permissions, k] : role.permissions.filter((p) => p !== k) })
  return (
    <div className="stack">
      <Card>
        <div className="two"><Field label={t('Name', 'الاسم')} value={role.name} onChange={(e) => onChange({ ...role, name: e.target.value })} /><div className="field"><label htmlFor="home">{t('Opens on', 'يفتح على')}</label><div className="input"><select id="home" value={role.home} onChange={(e) => onChange({ ...role, home: e.target.value as ScreenKey })}>{homes.map(([k, l]) => <option key={k} value={k}>{say(l)}</option>)}</select></div></div></div>
        <div className="row">{holders.length ? <><span className="muted">{t('Affects', 'يؤثر على')}</span><span className="wrap">{holders.map((p) => <span key={p.id} className="row"><Avatar name={p.name} />{p.name}</span>)}</span></> : n ? <span className="muted">{t(n === 1 ? '1 person has this role.' : `${n} people have this role.`, `لدى هذا الدور: ${counted(n, people)}.`)}</span> : <span className="muted">{t('Nobody has this role yet.', 'لا أحد لديه هذا الدور بعد.')}</span>}</div>
        <div><p className="small muted">{t('Pages this role sees', 'الصفحات التي يراها هذا الدور')}</p><div className="wrap">{sees.map((p) => <Chip key={p.path} icon={p.icon}>{say(p.name)}</Chip>)}{!sees.length && <Chip tone="warn">{t('none', 'لا شيء')}</Chip>}</div></div>
      </Card>
      {role.key === 'owner' && <p className="note">{t('The owner may do everything. Nobody can switch this off, also not by accident.', 'يمكن للمالك فعل كل شيء. لا يستطيع أحد إيقاف ذلك، ولا حتى بالخطأ.')}</p>}
      <div className="perm-groups">{groups.map((g) => <Card key={g[0]} title={say(g)}><div>{permissionList.filter((p) => p.group[0] === g[0]).map((p) => { const on = role.permissions.includes(p.key), top = role.key === 'owner', locked = top || (!mine.has(p.key) && !before.includes(p.key)); return <div key={p.key} className={cx((added.includes(p.key) || gone.includes(p.key)) && 'is-changed')}><Switch on={on} disabled={locked} onChange={(v) => flip(p.key, v)} label={say(p.label)} hint={locked && !top ? t('You do not have this yourself', 'لا تملك هذه الصلاحية') : undefined} /></div> })}</div></Card>)}</div>
      {saved && !saved.system && <Button tone="danger" onClick={() => setDrop(true)}>{t(`Delete ${saved.name}`, `حذف ${saved.name}`)}</Button>}
      {dirty && <div className="savebar"><div className="grow"><b className="label">{saved ? n === 1 && holders[0] ? t(`Changes for ${holders[0]?.name}`, `تغييرات تخص ${holders[0]?.name}`) : t(n === 1 ? 'Changes for 1 person' : `Changes for ${n} people`, n ? `تغييرات تخص ${counted(n, people)}` : 'لا أحد لديه هذا الدور بعد') : t('This role is new', 'هذا الدور جديد')}</b><ul>{added.length > 0 && <li>{t('Can now:', 'يمكنه الآن:')} {added.map(label).join(', ')}</li>}{gone.length > 0 && <li>{t('Can no longer:', 'لم يعد يمكنه:')} {gone.map(label).join(', ')}</li>}</ul></div>{saved && <Button onClick={onDone}>{t('Undo changes', 'تراجع')}</Button>}<Button tone="primary" disabled={busy || !role.name.trim()} onClick={async () => { setBusy(true); const ok = await act({ type: 'role.save', role }, [`${role.name} saved.`, `حُفظ ${role.name}.`]); setBusy(false); if (ok) onDone() }}>{t('Save role', 'احفظ الدور')}</Button></div>}
      {drop && saved && <Dialog title={t(`Delete ${saved.name}?`, `حذف ${saved.name}؟`)} onClose={() => setDrop(false)} footer={<><Button onClick={() => setDrop(false)}>{t('Keep it', 'إبقاء')}</Button><Button tone="danger" disabled={busy} onClick={async () => { setBusy(true); const ok = await act({ type: 'role.delete', id: saved.id }, [`${saved.name} deleted.`, `حُذف ${saved.name}.`]); setBusy(false); setDrop(false); if (ok) onDeleted() }}>{t(`Delete ${saved.name}`, `حذف ${saved.name}`)}</Button></>}><p>{n ? n === 1 && holders[0] ? t(`${holders[0]?.name} still has this role. Give them another one first.`, `ما زال هذا الدور لدى ${holders[0]?.name}. أعطه دورًا آخر أولًا.`) : t(n === 1 ? '1 person still has this role. Give them another one first.' : `${n} people still have this role. Give them another one first.`, `ما زال هذا الدور لدى ${counted(n, people)}. أعطهم دورًا آخر أولًا.`) : t('Nobody has this role. It cannot be brought back.', 'لا أحد لديه هذا الدور. لا يمكن استعادته.')}</p></Dialog>}
    </div>
  )
}
