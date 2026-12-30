'use client'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { PinMap } from '@/ui/PinMap'
import { counted, branchName, currencies, maySetAll, type Settings as S } from '@/lib/api'
import { toMinor } from '@/lib/format'
import { fromServer } from '@/lib/server'
import { Connected } from '@/lib/connect'
import { usePlaces } from '@/lib/places'
import { staffApi as api } from '@/lib/staff'
import { useList } from '@/office/use-list'
import { useCan, useMe, useMoney, useSend, useT, useWorld } from '@/lib/store'
import { overlap } from '@/office/hours'
import { Page } from '@/office/parts'
import { settingsSource } from '@/office/settings-source'
import { SpecialDays, specialProblem, WeekHours } from '@/office/WeekHours'
import { Button, Card, Field, Icon, Segmented, Switch } from '@/ui'

type Key = { [K in keyof S]-?: S[K] extends number ? K : never }[keyof S]
/** Drawn areas have their own fee, smallest order and reach. Then those of the branch count for nobody. */
function DrawnAreas() {
  const { here } = usePlaces(), id = here?.branch.id
  return id ? <AreasOf key={id} id={id} /> : null
}
function AreasOf({ id }: { id: string }) {
  const t = useT(), { items } = useList((_, signal) => api.get('/staff/branches/{id}/zones', { path: { id }, signal }))
  if (!items?.length) return null
  return <p className="note"><Icon name="pin" /><span>{t('This branch has drawn delivery areas. They decide the fee, the smallest delivery and how far we deliver, not the numbers on this page.', 'لهذا الفرع مناطق توصيل مرسومة. هي التي تحدد الرسم وأقل طلب ومدى التوصيل، لا الأرقام في هذه الصفحة.')} <Link href="/dashboard/branches/areas">{t('Open the areas', 'افتح المناطق')}</Link></span></p>
}
export default function SettingsPage() { return <Connected make={settingsSource}><Settings /></Connected> }
function Settings() {
  const t = useT(), w = useWorld(), me = useMe(), can = useCan(), shared = fromServer ? can('settings.manage') : !!me && maySetAll(w, me.id), here = !fromServer || can('branches.manage'), act = useSend(), [busy, setBusy] = useState(false), money = useMoney(), [patch, setPatch] = useState<Partial<S>>({}), [typed, setTyped] = useState<Partial<Record<Key, string>>>({})
  const s: S = { ...w.settings, ...patch }
  const set = (x: Partial<S>) => setPatch((p) => Object.fromEntries(Object.entries({ ...p, ...x }).filter(([k, v]) => v !== w.settings[k as keyof S])) as Partial<S>)
  const bad = new Set<string>(), note = (k: string, text: string) => { bad.add(k); return text }
  const num = (k: Key, label: string, o: { cents?: boolean; suffix?: string; hint?: string; max?: number; min?: number } = {}) => {
    const v = typed[k] ?? (o.cents ? (s[k] / 100).toFixed(2) : String(s[k])), n = toMinor(v, o.cents ? 2 : 0), wrong = n === null || n < (o.min ?? 0) || (o.max !== undefined && n > o.max)
    if (wrong) bad.add(k)
    return <Field label={label} dir="ltr" inputMode="decimal" value={v} {...(o.suffix ? { suffix: o.suffix } : {})} {...(o.hint ? { hint: o.hint } : {})} error={wrong ? (o.max !== undefined ? t(`Between ${o.min ?? 0} and ${o.max}`, `بين ${o.min ?? 0} و${o.max}`) : t('Type a number', 'أدخل رقمًا')) : null} onChange={(e) => { const x = e.target.value; setTyped({ ...typed, [k]: x }); const m = toMinor(x, o.cents ? 2 : 0); if (m !== null) set({ [k]: m }) }} />
  }
  const group = (legend: string, children: ReactNode, hint?: string) => <fieldset><legend>{legend}</legend>{children}{hint && <p className="field-hint">{hint}</p>}</fieldset>
  const tax = s.taxMode === 'INCLUDED' ? t(`A $10.00 pizza costs ${money(1000)}. The receipt says how much of it is tax.`, `بيتزا بسعر ${money(1000)} تبقى ${money(1000)}. ويذكر الإيصال قيمة الضريبة ضمنها.`) : t(`A $10.00 pizza costs ${money(1000 + Math.round(10 * s.taxPercent))} at the end.`, `بيتزا بسعر ${money(1000)} تصبح ${money(1000 + Math.round(10 * s.taxPercent))} في النهاية.`)
  if (s.week && overlap(s.week)) bad.add('week')
  if (s.special && specialProblem(s.special)) bad.add('special')
  if (fromServer && s.whishQr && !s.whishQrText.trim()) bad.add('whishQrText')
  if (fromServer && !s.addressEn.trim()) bad.add('addressEn')
  const approve = <Switch on={s.approveFirstRound} onChange={(approveFirstRound) => set({ approveFirstRound })} label={t('A waiter approves the first round', 'النادل يوافق على الجولة الأولى')} hint={t('Stops orders from someone who only has a photo of the code.', 'يمنع الطلبات ممن لديه صورة للرمز فقط.')} />
  const changed = Object.keys(patch).filter((k) => k !== 'longitude' || !('latitude' in patch)).length /* one pin, one change */, reset = () => { setPatch({}); setTyped({}) }
  return (
    <Page intro={t('Changes count for new orders. Orders that already exist keep their prices.', 'تسري التغييرات على الطلبات الجديدة، والطلبات الموجودة تحتفظ بأسعارها.')}>
      {here && <><h2>{t(`Only in ${branchName(w)[0]}`, `في فرع ${branchName(w)[1]} فقط`)}</h2>
      <div className="setting-grid">
        <Card title={t('Orders and delivery', 'الطلبات والتوصيل')}>
          <Switch on={s.paused} onChange={(paused) => set({ paused })} label={t('Pause new orders', 'إيقاف الطلبات الجديدة مؤقتًا')} hint={t('The menu stays open to read.', 'تبقى القائمة متاحة للقراءة.')} />
          {s.week ? null : <div className="two">{num('openHour', t('Opens at', 'يفتح الساعة'), { max: 23, suffix: ':00' })}{num('closeHour', t('Closes at', 'يغلق الساعة'), { min: 1, max: 24, suffix: ':00' })}</div>}
          <div className="two">{num('prepMin', t('Usual cooking time', 'وقت التحضير المعتاد'), { min: 5, max: 120, suffix: t('min', 'د') })}{num('autoRejectMin', t('Refuse if unanswered after', 'رفض تلقائي بعد'), { min: 2, max: 60, suffix: t('min', 'د') })}</div>
          <div className="two">{num('deliveryFeeMinor', t('Delivery fee', 'رسم التوصيل'), { cents: true, suffix: '$' })}{num('minOrderMinor', t('Smallest delivery', 'أقل طلب للتوصيل'), { cents: true, suffix: '$' })}</div>
          {fromServer && <DrawnAreas />}
          {num('codLimitMinor', t('Most cash on delivery', 'أقصى مبلغ نقدي عند التوصيل'), { cents: true, suffix: '$' })}
          {fromServer && approve}
        </Card>
        {s.week && <Card title={t('Hours', 'الدوام')}><WeekHours week={s.week} onChange={(week) => set({ week })} /><SpecialDays days={s.special ?? []} onChange={(special) => set({ special })} /></Card>}
        <Card title={t('Where we are', 'أين نحن')}>
          <PinMap at={s} onPick={(p) => set(p)} shop={s} km={bad.has('deliveryKm') ? w.settings.deliveryKm : s.deliveryKm} zoom={12} label={t('Place of the restaurant', 'مكان المطعم')} />
          <p className="field-hint">{t('Move the map until the pin is on the restaurant. The circle is how far we deliver.', 'حرّك الخريطة حتى يصبح الدبوس على المطعم. الدائرة هي مدى التوصيل.')} <span className="num">{s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}</span></p>
          {num('deliveryKm', t('We deliver up to', 'نوصل حتى'), { min: 1, max: 50, suffix: t('km', 'كم'), hint: t('In a straight line. The app refuses an address outside.', 'بخط مستقيم. يرفض التطبيق أي عنوان خارجها.') })}
        </Card>
        <Card title={t('Contact us on the website', 'صفحة اتصل بنا في الموقع')}>
          <div className="two is-long"><Field label={t('Phone', 'الهاتف')} dir="ltr" type="tel" maxLength={30} value={s.contactPhone} error={/^[+\d\s()-]*$/.test(s.contactPhone) ? null : note('contactPhone', t('Only digits', 'أرقام فقط'))} onChange={(e) => set({ contactPhone: e.target.value })} />
            <Field label={t('Email', 'البريد')} dir="ltr" type="email" maxLength={100} value={s.contactEmail} error={!s.contactEmail || /^\S+@\S+\.\S+$/.test(s.contactEmail) ? null : note('contactEmail', t('Not a whole address yet', 'العنوان غير مكتمل'))} onChange={(e) => set({ contactEmail: e.target.value })} /></div>
          <Field label={t('Address in English', 'العنوان بالإنجليزية')} dir="ltr" maxLength={120} value={s.addressEn} error={bad.has('addressEn') ? t('This one is needed', 'هذه الخانة مطلوبة') : null} onChange={(e) => set({ addressEn: e.target.value })} />
          <Field label={t('Address in Arabic', 'العنوان بالعربية')} dir="rtl" maxLength={120} value={s.addressAr} onChange={(e) => set({ addressAr: e.target.value })} />
          <p className="field-hint">{t('Leave one empty and the website leaves it out.', 'اترك الخانة فارغة فلا تظهر في الموقع.')}</p>
        </Card>
      </div></>}
      <h2>{t('In every branch', 'في كل الفروع')}</h2>
      {shared ? <div className="setting-grid">
        <Card title={t('Money and tax', 'المال والضريبة')}>
          {group(t('Tax', 'الضريبة'), <Segmented label={t('Tax', 'الضريبة')} value={s.taxMode} onChange={(taxMode) => set({ taxMode })} options={[{ value: 'INCLUDED', label: t('Inside the prices', 'ضمن الأسعار') }, { value: 'ADDED', label: t('Added at the end', 'تُضاف في النهاية') }]} />, tax)}
          <div className="two">{num('taxPercent', t('Tax', 'الضريبة'), { suffix: '%', max: 50 })}{num('servicePercent', t('Service at tables', 'خدمة الطاولات'), { suffix: '%', max: 30 })}</div>
          {num('rate', t('Pounds for one dollar', 'ليرة لكل دولار'), { suffix: 'LBP', min: 1, max: 10_000_000, hint: t('Used at the moment of payment and saved with it.', 'يُستخدم لحظة الدفع ويُحفظ معه.') })}
          {fromServer && patch.rate === undefined && <Button icon="check" disabled={busy} onClick={async () => { setBusy(true); await act({ type: 'settings.save', patch: { rate: w.settings.rate } }, ['The rate counts for today.', 'السعر معتمد لليوم.']); setBusy(false) }}>{t('Still right today', 'ما زال صحيحًا اليوم')}</Button>}
          <div className="two">{(['currency', 'secondCurrency'] as const).map((k) => <div key={k} className="field"><label htmlFor={k}>{k === 'currency' ? t('Main currency', 'العملة الرئيسية') : t('Second currency', 'العملة الثانية')}</label><div className="input"><select id={k} value={s[k]} disabled={fromServer || k === 'currency'} onChange={(e) => set({ [k]: e.target.value })}>{k === 'currency' ? <option>{s.currency}</option> : <option>LBP</option>}{k !== 'currency' && s[k] !== 'LBP' && <option>{s[k]}</option>}</select></div></div>)}</div>
          <p className="field-hint">{t(`The main currency is fixed after the first order. Ready for later: ${Object.keys(currencies).filter((c) => !['USD', 'LBP'].includes(c)).join(', ')}.`, `العملة الرئيسية ثابتة بعد أول طلب. جاهزة لاحقًا: ${Object.keys(currencies).filter((c) => !['USD', 'LBP'].includes(c)).join('، ')}.`)}</p>
        </Card>
        <Card title={t('Whish payments', 'مدفوعات ويش')}>
          {!fromServer && group(t('Connection', 'الاتصال'), <Segmented label={t('Connection', 'الاتصال')} value={s.whishMode} onChange={(whishMode) => set({ whishMode })} options={[{ value: 'SIMULATION', label: t('Simulation', 'محاكاة') }, { value: 'DEMO_API', label: t('Demo API', 'واجهة تجريبية') }, { value: 'LIVE', label: t('Real', 'حقيقي') }]} />)}
          {s.whishMode === 'SIMULATION' ? <p className="note">{fromServer ? t('Payments with Whish are practice only: no money moves.', 'الدفع عبر ويش للتجربة فقط: لا أموال حقيقية.') : t('No money moves. The demo panel decides if a payment works.', 'لا أموال حقيقية. لوحة العرض تقرر نجاح الدفع.')}</p> : <p className="note note-warn"><Icon name="alert" />{t('Not connected in this design version: payments still run as a simulation. The keys belong on the server, never on this page.', 'غير متصل في نسخة التصميم هذه: يبقى الدفع محاكاة. المفاتيح مكانها الخادم وليس هذه الصفحة.')}</p>}
          <Switch on={s.whishQr} onChange={(whishQr) => set({ whishQr })} label={t('Accept our own Whish QR code', 'قبول رمز ويش الخاص بنا')} hint={t('Works without a connection. Staff check that the money arrived.', 'يعمل دون اتصال. الموظف يتأكد من وصول المبلغ.')} />
          {s.whishQr && <Field label={t('What the QR code contains', 'محتوى الرمز')} dir="ltr" maxLength={500} value={s.whishQrText} error={bad.has('whishQrText') ? t('Without this there is no code to show', 'بدون هذا لا يوجد رمز لعرضه') : null} onChange={(e) => set({ whishQrText: e.target.value })} />}
        </Card>
        <Card title={t('At the tables', 'على الطاولات')}>
          {group(t('Guests pay', 'يدفع الضيوف'), <Segmented label={t('Guests pay', 'يدفع الضيوف')} value={s.payTable} onChange={(payTable) => set({ payTable })} options={[{ value: 'END', label: t('At the end', 'في النهاية') }, ...(fromServer && s.payTable !== 'BEFORE' ? [] : [{ value: 'BEFORE' as const, label: t('Before cooking', 'قبل الطهي') }])]} />, t('At the end lets friends join late and order more rounds.', 'الدفع في النهاية يتيح انضمام الأصدقاء لاحقًا وطلب جولات أخرى.'))}
          {group(t('Print the receipt', 'طباعة الإيصال'), <Segmented label={t('Print the receipt', 'طباعة الإيصال')} value={s.printAt} onChange={(printAt) => set({ printAt })} options={[{ value: 'PAYMENT', label: t('When they pay', 'عند الدفع') }, { value: 'ORDER', label: t('With every order', 'مع كل طلب') }]} />)}
          {!fromServer && approve}
        </Card>
        <Card title={t('Signing in', 'تسجيل الدخول')}>
          {group(t('Customers get their code by', 'يصل الرمز إلى الزبائن عبر'), <Segmented label={t('Code by', 'الرمز عبر')} value={s.loginCode} onChange={(loginCode) => set({ loginCode })} options={[{ value: 'EMAIL', label: t('Email', 'البريد') }, { value: 'PHONE', label: t('Phone', 'الهاتف') }]} />, s.loginCode === 'PHONE' ? t('Needs a paid message service later. Email is free.', 'يحتاج لاحقًا إلى خدمة رسائل مدفوعة. البريد مجاني.') : t('Free, and works from the first day.', 'مجاني ويعمل من اليوم الأول.'))}
        </Card>
      </div> : <p className="note"><Icon name="lock" />{t('Tax, payments, the rules at the tables and signing in are the same everywhere. Only someone with the settings for all branches can change them.', 'الضريبة والمدفوعات وقواعد الطاولات وتسجيل الدخول واحدة في كل مكان. لا يغيّرها إلا من يملك إعدادات كل الفروع.')}</p>}
      {(changed > 0 || bad.size > 0) && <div className="savebar"><b className="label grow">{bad.size ? t('One of the fields needs another look.', 'إحدى الخانات تحتاج إلى مراجعة.') : t(changed === 1 ? '1 change' : `${changed} changes`, counted(changed, ['تغيير واحد', 'تغييران', 'تغييرات', 'تغييرًا']))}</b><Button onClick={reset}>{t('Undo changes', 'تراجع')}</Button><Button tone="primary" disabled={busy || bad.size > 0 || !changed} onClick={async () => { setBusy(true); const ok = await act({ type: 'settings.save', patch }, ['Settings saved.', 'حُفظت الإعدادات.']); setBusy(false); if (ok) reset() }}>{t('Save settings', 'احفظ الإعدادات')}</Button></div>}
    </Page>
  )
}
