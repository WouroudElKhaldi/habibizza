'use client'
import { useState } from 'react'
import { counted, newId, type Promo } from '@/lib/api'
import { dayClock, toMinor } from '@/lib/format'
import { useLang, useMoney, useNow, useSend, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { offersSource } from '@/office/offers-source'
import { Page } from '@/office/parts'
import { Button, Card, Chip, Dialog, Empty, Field, Segmented, Switch } from '@/ui'

export default function PromotionsPage() { return <Connected make={offersSource}><Promotions /></Connected> }
function Promotions() {
  const t = useT(), w = useWorld(), act = useSend(), money = useMoney(), [lang] = useLang(), now = useNow(), [edit, setEdit] = useState<Promo | null>(null)
  const what = (p: Promo) => (p.type === 'PERCENTAGE' ? t(`${p.value}% off`, `خصم ${p.value}%`) : p.type === 'FIXED_AMOUNT' ? t(`${money(p.value)} off`, `خصم ${money(p.value)}`) : t('Free delivery', 'توصيل مجاني'))
  return (
    <Page intro={t('One code and the best automatic offer count per order. Codes do not work at tables.', 'يُحتسب رمز واحد وأفضل عرض تلقائي لكل طلب. الرموز لا تعمل على الطاولات.')} end={<Button tone="primary" icon="plus" onClick={() => setEdit({ id: newId(), name: '', type: 'PERCENTAGE', value: 10, minSubtotalMinor: 0, active: true, used: 0 })}>{t('New promotion', 'عرض جديد')}</Button>}>
      {w.promos.length ? <div className="cards">{w.promos.map((p) => { const over = !!p.endsAt && p.endsAt < now, full = !!p.limit && (p.used ?? 0) >= p.limit; return (
        <Card key={p.id} title={<bdi>{p.name}</bdi>} end={over ? <Chip tone="bad">{t('Ended', 'انتهى')}</Chip> : full ? <Chip tone="warn">{t('Used up', 'استُنفد')}</Chip> : p.active ? <Chip tone="good">{t('Running', 'فعّال')}</Chip> : <Chip>{t('Off', 'متوقف')}</Chip>}>
          <p className="promo-what">{what(p)}</p>
          <p className="muted">{[p.code ? t(`with the code ${p.code}`, `مع الرمز ${p.code}`) : p.code === '' ? t('has no code yet', 'بلا رمز بعد') : t('automatic', 'تلقائي'), p.moreCodes ? t(`and ${p.moreCodes} more`, `و${p.moreCodes} غيره`) : '', p.minSubtotalMinor ? t(`from ${money(p.minSubtotalMinor)}`, `من ${money(p.minSubtotalMinor)}`) : '', p.endsAt ? t(`until ${dayClock(p.endsAt, lang)}`, `حتى ${dayClock(p.endsAt, lang)}`) : ''].filter(Boolean).join(' · ')}</p>
          {p.used !== undefined && <p className="small">{p.limit ? t(`Used ${p.used} of ${p.limit} times`, `استُخدم ${p.used} من ${p.limit}`) : t(p.used === 1 ? 'Used once' : `Used ${p.used} times`, `استُخدم ${counted(p.used, ['مرة واحدة', 'مرتين', 'مرات', 'مرة'])}`)}</p>}
          <div className="row between"><Switch on={p.active} onChange={(active) => void act({ type: 'promo.save', promo: { ...p, active } }, active ? [`${p.name} is running.`, `العرض فعّال: ${p.name}`] : [`${p.name} is off.`, `توقف العرض: ${p.name}`])} label={t('Running', 'فعّال')} /><Button icon="edit" onClick={() => setEdit(p)}>{t('Edit', 'تعديل')}</Button></div>
        </Card>) })}</div> : <Empty icon="tag" title={t('No promotions yet. A small one for the first order works well.', 'لا عروض بعد. خصم صغير على أول طلب بداية جيدة.')} />}
      {edit && <Editor start={edit} onClose={() => setEdit(null)} />}
    </Page>
  )
}
function Editor({ start, onClose }: { start: Promo; onClose: () => void }) {
  const t = useT(), w = useWorld(), act = useSend(), [busy, setBusy] = useState(false), [p, setP] = useState(start)
  const [value, setValue] = useState(start.type === 'FIXED_AMOUNT' ? (start.value / 100).toFixed(2) : String(start.value)), [min, setMin] = useState((start.minSubtotalMinor / 100).toFixed(2)), [limit, setLimit] = useState(String(start.limit ?? '')), [end, setEnd] = useState(start.endsAt ? new Date(start.endsAt - new Date(start.endsAt).getTimezoneOffset() * 60_000).toISOString().slice(0, 10) : '')
  const v = p.type === 'FREE_DELIVERY' ? 0 : p.type === 'FIXED_AMOUNT' ? toMinor(value) : toMinor(value, 0), m = toMinor(min)
  const twice = !!p.code && w.promos.some((x) => x.id !== p.id && x.code?.toLowerCase() === p.code?.toLowerCase()), code = p.code?.trim().toUpperCase() ?? '', badCode = !!code && !/^[A-Z0-9-]{3,30}$/.test(code), badValue = p.type !== 'FREE_DELIVERY' && (!v || (p.type === 'PERCENTAGE' && v > 100))
  const save = async () => {
    const { code: _c, limit: _l, endsAt: _e, ...rest } = p
    setBusy(true)
    const ok = await act({ type: 'promo.save', promo: { ...rest, value: v ?? 0, minSubtotalMinor: m ?? 0, ...(code ? { code } : {}), ...(code && Number(limit) > 0 ? { limit: Number(limit) } : {}), ...(end ? { endsAt: new Date(end + 'T23:59:59').getTime() } : {}) } }, ['Promotion saved.', 'حُفظ العرض.'])
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={start.name || t('New promotion', 'عرض جديد')} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" disabled={busy || !p.name.trim() || badValue || badCode || m === null || twice} onClick={() => void save()}>{t('Save promotion', 'احفظ العرض')}</Button></>}>
      <Field label={t('Name', 'الاسم')} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
      <fieldset><legend>{t('What they get', 'ما يحصلون عليه')}</legend><Segmented label={t('Kind', 'النوع')} value={p.type} onChange={(type) => { setP({ ...p, type }); setValue(type === 'PERCENTAGE' ? '10' : '3.00') }} options={[{ value: 'PERCENTAGE', label: t('Percent off', 'نسبة') }, { value: 'FIXED_AMOUNT', label: t('Amount off', 'مبلغ') }, { value: 'FREE_DELIVERY', label: t('Free delivery', 'توصيل مجاني') }]} /></fieldset>
      <div className="two">{p.type !== 'FREE_DELIVERY' && <Field label={t('How much', 'القيمة')} suffix={p.type === 'PERCENTAGE' ? '%' : '$'} inputMode="decimal" dir="ltr" value={value} onChange={(e) => setValue(e.target.value)} error={badValue ? t('Check this number', 'راجع هذا الرقم') : null} />}<Field label={t('Order from', 'لطلب من')} suffix="$" inputMode="decimal" dir="ltr" value={min} onChange={(e) => setMin(e.target.value)} /></div>
      <Field label={t('Code', 'الرمز')} dir="ltr" value={p.code ?? ''} onChange={(e) => setP({ ...p, code: e.target.value.replace(/\s/g, '') })} hint={t('Leave empty for an automatic offer.', 'اتركه فارغًا لعرض تلقائي.')} error={badCode ? t('3 to 30 English letters and numbers.', 'من 3 إلى 30 حرفًا إنكليزيًا ورقمًا.') : twice ? t('Another promotion has this code.', 'هذا الرمز مستخدم في عرض آخر.') : null} />
      <div className="two">{code && <Field label={t('How many times', 'عدد المرات')} inputMode="numeric" dir="ltr" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} hint={t('Empty: no limit', 'فارغ: بلا حد')} />}<Field label={t('Last day', 'آخر يوم')} type="date" value={end} onChange={(e) => setEnd(e.target.value)} hint={t('Empty: no end', 'فارغ: بلا نهاية')} /></div>
    </Dialog>
  )
}
