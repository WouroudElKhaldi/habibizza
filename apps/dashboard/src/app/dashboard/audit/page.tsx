'use client'
import { useState } from 'react'
import { fromServer } from '@/lib/server'
import { branchName, matches } from '@/lib/api'
import { dayClock, payName } from '@/lib/format'
import { useLang, useMe, useMore, usePick, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { historySource } from '@/office/history-source'
import { Page } from '@/office/parts'
import { Avatar, Button, Card, Empty, Search } from '@/ui'

/** The system writes these in English. A name missing here simply stays in English. */
const arabic: Record<string, string> = {
  'Dish voided': 'أُلغي طبق', 'Dish given': 'قُدّم طبق ضيافة', 'Discount given': 'أُعطي خصم',
  'Order rejected': 'رُفض الطلب', 'Order cancelled': 'أُلغي الطلب', 'Marked as finished': 'سُجّل أنه نفد', 'Back in stock': 'متوفر من جديد', 'Table moved': 'نُقلت الطاولة', 'Bill written off': 'شُطبت الفاتورة',
  'Whish QR payment confirmed': 'تأكيد دفعة رمز ويش', 'Cash in': 'إدخال نقد', 'Cash out': 'إخراج نقد', 'Cash to give back by hand': 'نقد يجب إعادته يدويًا', 'Drawer closed for somebody else': 'أُغلق درج شخص آخر', 'Drawer closed': 'أُغلق الدرج', 'Menu edited': 'عُدّلت القائمة', 'Pizza added': 'أُضيفت بيتزا', 'Shown on the menu': 'أُظهر في القائمة', 'Hidden from the menu': 'أُخفي من القائمة',
  'Catalogue import': 'استيراد من الكتالوج', 'Promotion saved': 'حُفظ العرض', 'Settings changed': 'تغيّرت الإعدادات', 'Look published': 'نُشر المظهر', 'Look taken back': 'أُعيد المظهر السابق', 'Branch added': 'أُضيف فرع', 'Branch changed': 'عُدّل الفرع', 'Role saved': 'حُفظ الدور', 'Role deleted': 'حُذف الدور', 'Person changed': 'عُدّل موظف', 'Person added': 'أُضيف موظف',
  'Table saved': 'حُفظت الطاولة', 'QR code replaced': 'استُبدل الرمز', 'Refund requested': 'طُلب استرداد', 'Refund approved': 'قُبل الاسترداد', 'Refund denied': 'رُفض الاسترداد',
}
export default function AuditPage() { return <Connected make={historySource}><Audit /></Connected> }
function Audit() {
  const t = useT(), say = usePick(), w = useWorld(), me = useMe(), more = useMore(), [busy, setBusy] = useState(false), /** The server sends only what this person may see. */ tied = !fromServer && !!me?.branches?.length, [at, setAt] = useState(''), [lang] = useLang(), [q, setQ] = useState(''), [who, setWho] = useState(''), [n, setN] = useState(50)
  const people = [...new Set(w.audit.map((a) => a.by))], list = w.audit.filter((a) => (!tied || a.branch === w.branch) && (!at || a.branch === at) && (!who || a.by === who) && matches(q, a.by, a.what, a.ar?.what ?? arabic[a.what] ?? '', a.detail, a.ar?.detail ?? ''))
  return (
    <Page intro={t('Written by the system. Nobody can change or delete a line, not even the owner.', 'يكتبه النظام. لا أحد يستطيع تعديل سطر أو حذفه، ولا حتى المالك.')}>
      <div className="filters"><Search value={q} onChange={setQ} label={t('Find a change', 'ابحث عن تغيير')} /><div className="input"><select aria-label={t('Person', 'الشخص')} value={who} onChange={(e) => setWho(e.target.value)}><option value="">{t('Everyone', 'الجميع')}</option>{people.map((p) => <option key={p}>{p}</option>)}</select></div>{!tied && <div className="input"><select aria-label={t('Branch', 'الفرع')} value={at} onChange={(e) => setAt(e.target.value)}><option value="">{t('All branches', 'كل الفروع')}</option>{w.branches.map((b) => <option key={b.id} value={b.id}>{say(b.name)}</option>)}</select></div>}</div>
      <Card>{list.length ? <div className="table-wrap"><table><thead><tr><th>{t('When', 'متى')}</th><th>{t('Who', 'من')}</th><th>{t('Branch', 'الفرع')}</th><th>{t('What', 'ماذا')}</th><th>{t('Details', 'التفاصيل')}</th></tr></thead><tbody>{list.slice(0, n).map((a) => <tr key={a.id}><td className="num nowrap">{dayClock(a.at, lang)}</td><td><span className="row"><Avatar name={a.by} />{t(a.by, a.ar?.by ?? a.by)}</span></td><td>{a.branch ? say(branchName(w, a.branch)) : '–'}</td><td className="label">{t(a.what, a.ar?.what ?? arabic[a.what] ?? a.what)}</td><td className="muted">{t(...(a.ar ? [a.detail, a.ar.detail] as const : payName(a.detail)))}</td></tr>)}</tbody></table></div> : <Empty icon="list" title={w.audit.length ? t('No change fits this search.', 'لا تغيير يطابق البحث.') : t('Nothing has been changed yet.', 'لم يتغير شيء بعد.')} />}
        {(list.length > n || more) && <Button disabled={busy} onClick={async () => { if (list.length <= n + 50 && more) { setBusy(true); await more(); setBusy(false) } setN(n + 50) }}>{t('Show older', 'الأقدم')}</Button>}</Card>
    </Page>
  )
}
