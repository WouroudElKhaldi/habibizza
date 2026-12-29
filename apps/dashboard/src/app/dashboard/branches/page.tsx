'use client'
import Link from 'next/link'
import { useState } from 'react'
import { branchOf, isOwner, newId, type Branch } from '@/lib/api'
import { setBranch, useAct, useCan, useMe, useNow, usePick, useT, useWorld } from '@/lib/store'
import { Page } from '@/office/parts'
import { lateNow, report } from '@/office/report'
import { BranchState, useMyBranches } from '@/shell/Branches'
import { Button, Card, Chip, Dialog, Field, Icon, Money, Switch } from '@/ui'

export default function Branches() {
  const t = useT(), say = usePick(), w = useWorld(), me = useMe(), now = useNow(), can = useCan(), mine = useMyBranches(), [edit, setEdit] = useState<Branch | null>(null), all = !!me && (isOwner(w, me) || !me.branches?.length)
  return (
    <Page intro={t('One menu, one set of prices and one look for all. Each branch has its own floor plan, tables, orders, till, stock, hours and delivery.', 'قائمة واحدة وأسعار واحدة ومظهر واحد للجميع. ولكل فرع مخططه وطاولاته وطلباته وصندوقه ومخزونه ودوامه وتوصيله.')} end={all && <Button tone="primary" icon="plus" onClick={() => setEdit({ id: newId(), name: ['', ''], active: false })}>{t('Add a branch', 'أضف فرعًا')}</Button>}>
      <div className="branch-grid">
        {mine.map((x) => { const b = branchOf(x), r = report(x, now, 1), late = lateNow(x, now).length, s = x.settings, here = x.branch === w.branch; return b && (
          <Card key={b.id} title={say(b.name)} end={<BranchState w={x} />}>
            <p className="muted">{say([s.addressEn || s.addressAr, s.addressAr || s.addressEn]) || t('No address yet', 'لا عنوان بعد')}</p>
            <dl className="branch-facts">
              <div><dt>{t('Sales today', 'مبيعات اليوم')}</dt><dd><Money minor={r.sales} /></dd></div>
              <div><dt>{t('Orders today', 'طلبات اليوم')}</dt><dd className="num">{r.orders}</dd></div>
              <div><dt>{t('Tables taken', 'طاولات مشغولة')}</dt><dd className="num"><bdi dir="ltr">{x.tables.filter((y) => y.sessionId).length} / {x.tables.length}</bdi></dd></div>
              <div><dt>{t('Late right now', 'متأخرة الآن')}</dt><dd className={late ? 'num danger' : 'num'}>{late}</dd></div>
            </dl>
            {!b.active && <p className="note">{t('Guests do not see this branch yet. Set its place and hours, draw its floor plan, then show it.', 'لا يرى الضيوف هذا الفرع بعد. حدّد مكانه ودوامه وارسم مخططه، ثم أظهره.')}</p>}
            <div className="wrap">
              {here ? <Chip tone="brand" icon="check">{t('You are here', 'أنت هنا')}</Chip> : <Button tone="dark" onClick={() => setBranch(b.id)}>{t('Work in this branch', 'اعمل في هذا الفرع')}</Button>}
              {can('settings.manage', 'branches.manage') && <Link className="btn btn-quiet" href="/dashboard/settings" onClick={() => setBranch(b.id)}><Icon name="gear" /><span>{t('Place and hours', 'المكان والدوام')}</span></Link>}
              {can('tables.manage') && <Link className="btn btn-quiet" href="/dashboard/floor-plan" onClick={() => setBranch(b.id)}><Icon name="plan" /><span>{t('Floor plan', 'المخطط')}</span></Link>}
              {all && <Button icon="edit" onClick={() => setEdit(b)}>{t('Edit', 'تعديل')}</Button>}
            </div>
          </Card>) })}
      </div>
      {edit && <Editor start={edit} onClose={() => setEdit(null)} />}
    </Page>
  )
}

function Editor({ start, onClose }: { start: Branch; onClose: () => void }) {
  const t = useT(), w = useWorld(), act = useAct(), [en, setEn] = useState(start.name[0]), [ar, setAr] = useState(start.name[1]), [active, setActive] = useState(start.active), fresh = !w.branches.some((b) => b.id === start.id)
  const same = (x: string) => !!x.trim() && w.branches.some((b) => b.id !== start.id && b.name.some((n) => n.toLowerCase() === x.trim().toLowerCase())), taken = t('Another branch has this name.', 'هناك فرع آخر بهذا الاسم.')
  const last = start.active && !w.branches.some((b) => b.active && b.id !== start.id)
  const save = () => {
    const name: Branch['name'] = [en.trim(), ar.trim()]
    if (!act({ type: 'branch.save', branch: { ...start, name, active } }, fresh ? [`${name[0]} is added, with an example floor plan. Now set its place and hours.`, `أُضيف فرع ${name[1]} مع مخطط كمثال. حدّد الآن مكانه ودوامه.`] : ['Branch saved.', 'حُفظ الفرع.'])) return
    if (fresh) setBranch(start.id)
    onClose()
  }
  return (
    <Dialog title={fresh ? t('Add a branch', 'أضف فرعًا') : t(`Branch ${start.name[0]}`, `فرع ${start.name[1]}`)} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" disabled={!en.trim() || !ar.trim() || same(en) || same(ar)} onClick={save}>{fresh ? t('Add', 'أضف') : t('Save', 'حفظ')}</Button></>}>
      <Field label={t('Name in English', 'الاسم بالإنجليزية')} dir="ltr" maxLength={40} value={en} error={same(en) ? taken : null} onChange={(e) => setEn(e.target.value)} />
      <Field label={t('Name in Arabic', 'الاسم بالعربية')} dir="rtl" maxLength={40} value={ar} error={same(ar) ? taken : null} onChange={(e) => setAr(e.target.value)} />
      {!fresh && <Switch on={active} disabled={last} onChange={setActive} label={t('Show it to guests', 'أظهره للضيوف')} hint={last ? t('At least one branch stays visible.', 'يجب أن يبقى فرع واحد ظاهرًا على الأقل.') : t('Hidden: not on the website or in the app, and it takes no new orders. Nothing is deleted.', 'عند الإخفاء: لا يظهر في الموقع ولا في التطبيق ولا يستقبل طلبات جديدة. لا يُحذف شيء.')} />}
    </Dialog>
  )
}
