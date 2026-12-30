'use client'
import { type Demo, type Text } from '@/lib/api'
import { leaveExample } from '@/lib/example'
import { hasServer } from '@/lib/server'
import { getStore, usePick, useT, useWorld } from '@/lib/store'
import { Button, Dialog, Segmented, Switch } from '@/ui'
import { toast } from '@/ui/toast'

const screens: [Demo['screen'], Text][] = [['normal', ['Normal', 'عادي']], ['loading', ['Loading', 'تحميل']], ['empty', ['Empty', 'فارغ']], ['offline', ['Offline', 'غير متصل']], ['error', ['Error', 'خطأ']], ['soldout', ['Sold out', 'نفد']], ['closed', ['Closed', 'مغلق']]]
const payments: [Demo['payment'], Text][] = [['paid', ['Paid', 'مدفوع']], ['failed', ['Failed', 'فشل']], ['slow', ['Slow', 'بطيء']], ['unknown', ['Unknown', 'غير معروف']]]

/** Ctrl + . — everything the fake restaurant can be forced to do. Works in every window at once. */
export function DemoPanel({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), { demo, tables } = useWorld()
  const set = (patch: Partial<Demo>) => { getStore().dispatch({ type: 'demo.set', patch }) }
  return (
    <Dialog side title={t('Demo controls', 'أدوات العرض التجريبي')} sub={t('Nothing here is real. Changes reach every open window.', 'لا شيء هنا حقيقي. التغييرات تصل إلى كل النوافذ.')} onClose={onClose}>
      <div className="stack">
        {hasServer && <Button tone="primary" icon="undo" onClick={leaveExample}>{t('Back to the real restaurant', 'العودة إلى المطعم الحقيقي')}</Button>}
        <fieldset><legend>{t('Screens show', 'حالة الشاشات')}</legend><Segmented label={t('Screens show', 'حالة الشاشات')} value={demo.screen} onChange={(screen) => set({ screen })} options={screens.map(([value, l]) => ({ value, label: say(l) }))} /></fieldset>
        <fieldset><legend>{t('Online payments', 'الدفع الإلكتروني')}</legend><Segmented label={t('Online payments', 'الدفع الإلكتروني')} value={demo.payment} onChange={(payment) => set({ payment })} options={payments.map(([value, l]) => ({ value, label: say(l) }))} /></fieldset>
        <fieldset><legend>{t('Who cooks', 'من يطبخ')}</legend><Segmented label={t('Who cooks', 'من يطبخ')} value={demo.kitchen} onChange={(kitchen) => set({ kitchen })} options={[{ value: 'AUTO', label: t('Orders cook themselves', 'الطلبات تُطهى تلقائيًا') }, { value: 'STAFF', label: t('Staff move them', 'الموظفون يحركونها') }]} /></fieldset>
        <fieldset><legend>{t('Speed', 'السرعة')}</legend><Segmented label={t('Speed', 'السرعة')} value={demo.speed} onChange={(speed) => set({ speed })} options={([1, 5, 20] as const).map((value) => ({ value, label: `${value}×` }))} /></fieldset>
        <Switch on={demo.late} onChange={(late) => set({ late })} label={t('Kitchen runs late', 'المطبخ متأخر')} />
        <Switch on={demo.rejectNext} onChange={(rejectNext) => set({ rejectNext })} label={t('Refuse the next order', 'رفض الطلب التالي')} />
        <fieldset><legend>{t('Open beside this window', 'افتح بجانب هذه النافذة')}</legend>
          <div className="wrap"><a className="pill" href="/app" target="_blank" rel="noreferrer">{t('Phone app', 'تطبيق الهاتف')}</a>{tables.slice(0, 4).map((x) => <a key={x.id} className="pill" href={`/t/${x.token}`} target="_blank" rel="noreferrer">{t(`Table ${x.number}`, `طاولة ${x.number}`)}</a>)}</div>
        </fieldset>
        <Button tone="danger" icon="undo" onClick={() => { getStore().dispatch({ type: 'demo.reset' }); toast({ text: ['The restaurant is back to the start.', 'عاد المطعم إلى البداية.'], tone: 'good' }); onClose() }}>{t('Reset the whole demo', 'إعادة ضبط العرض')}</Button>
      </div>
    </Dialog>
  )
}
