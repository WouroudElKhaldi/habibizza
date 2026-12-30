'use client'
import type { Hours, SpecialDay } from '@/lib/api'
import { useLang, useT } from '@/lib/store'
import { Button, IconButton, Switch } from '@/ui'
import { clockOf, overlap, spanOf } from './hours'

const EVENING = { opensMin: 660, closesMin: 1380 }
type Span = { opensMin: number; closesMin: number }
function Times({ day, span, onChange, onRemove }: { day: string; span: Span; onChange: (s: Span) => void; onRemove?: () => void }) {
  const t = useT(), from = clockOf(span.opensMin), to = clockOf(span.closesMin), set = (a: string, b: string) => { const s = spanOf(a, b); if (s) onChange(s) }
  return (
    <div className="row" dir="ltr">
      <div className="input"><input type="time" aria-label={t(`${day}: opens`, `${day}: يفتح`)} value={from} onChange={(e) => set(e.target.value, to)} /></div>–
      <div className="input"><input type="time" aria-label={t(`${day}: closes`, `${day}: يغلق`)} value={to} onChange={(e) => set(from, e.target.value)} /></div>
      {onRemove && <IconButton icon="x" label={t(`Take away ${from} on ${day}`, `احذف ${from} يوم ${day}`)} onClick={onRemove} />}
    </div>
  )
}
/** 4 January 2026 was a Sunday. */
const useDayNames = () => { const [lang] = useLang(), f = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-LB' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }); return Array.from({ length: 7 }, (_, i) => f.format(Date.UTC(2026, 0, 4 + i))) }

/** The opening hours of a branch: every day its own, with a break in the afternoon if somebody wants one. */
export function WeekHours({ week, onChange }: { week: Hours[]; onChange: (w: Hours[]) => void }) {
  const t = useT(), names = useDayNames(), order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <fieldset><legend>{t('Opening hours', 'ساعات العمل')}</legend>
      {order.map((d) => { const mine = week.map((h, i) => ({ h, i })).filter((x) => x.h.dayOfWeek === d), name = names[d] ?? '', last = mine.at(-1)?.h; return (
        <div key={d} className="day-hours">
          <Switch on={mine.length > 0} label={name} hint={mine.length ? '' : t('Closed', 'مغلق')} onChange={(on) => onChange(on ? [...week, { dayOfWeek: d, ...EVENING }] : week.filter((h) => h.dayOfWeek !== d))} />
          {mine.map(({ h, i }) => <Times key={i} day={name} span={h} onChange={(s) => onChange(week.map((x, k) => (k === i ? { dayOfWeek: d, ...s } : x)))} {...(mine.length > 1 ? { onRemove: () => onChange(week.filter((_, k) => k !== i)) } : {})} />)}
          {last && mine.length < 3 && last.closesMin <= 1320 && <Button small icon="plus" onClick={() => onChange([...week, { dayOfWeek: d, opensMin: last.closesMin + 60, closesMin: last.closesMin + 120 }])}>{t('Open again later', 'يفتح مجددًا لاحقًا')}</Button>}
        </div>) })}
      <Button small onClick={() => { const monday = week.filter((h) => h.dayOfWeek === 1); onChange(order.flatMap((d) => monday.map((h) => ({ ...h, dayOfWeek: d })))) }}>{t('Every day like Monday', 'كل الأيام مثل الاثنين')}</Button>
      <p className="field-hint">{t('Closing after midnight counts for the evening before.', 'الإغلاق بعد منتصف الليل يُحسب لليلة السابقة.')}</p>
      {overlap(week) && <p className="field-error" role="alert">{t('Two of these times overlap.', 'هناك وقتان متداخلان.')}</p>}
    </fieldset>
  )
}

export const specialProblem = (days: SpecialDay[]) => days.some((d) => !d.date) || new Set(days.map((d) => d.date)).size < days.length
/** Holidays, and days with other hours. */
export function SpecialDays({ days, onChange }: { days: SpecialDay[]; onChange: (d: SpecialDay[]) => void }) {
  const t = useT(), set = (i: number, x: Partial<SpecialDay>) => onChange(days.map((d, k) => (k === i ? { ...d, ...x } : d))), today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(new Date())
  return (
    <fieldset><legend>{t('Holidays and special days', 'العطل والأيام الخاصة')}</legend>
      {days.map((d, i) => (
        <div key={i} className="day-hours">
          <div className="row"><div className="input grow"><input type="date" min={today} aria-label={t('Date', 'التاريخ')} value={d.date} onChange={(e) => set(i, { date: e.target.value })} /></div><IconButton icon="x" label={t(`Take away ${d.date}`, `احذف ${d.date}`)} onClick={() => onChange(days.filter((_, k) => k !== i))} /></div>
          <div className="input"><input aria-label={t('What for', 'المناسبة')} placeholder={t('What for, for example Eid', 'المناسبة، مثل عيد الفطر')} maxLength={120} value={d.reason ?? ''} onChange={(e) => set(i, { reason: e.target.value })} /></div>
          <Switch on={d.isClosed} label={t('Closed all day', 'مغلق طوال اليوم')} onChange={(isClosed) => set(i, isClosed ? { isClosed } : { isClosed, opensMin: d.opensMin ?? EVENING.opensMin, closesMin: d.closesMin ?? EVENING.closesMin })} />
          {!d.isClosed && <Times day={d.date} span={{ opensMin: d.opensMin ?? EVENING.opensMin, closesMin: d.closesMin ?? EVENING.closesMin }} onChange={(s) => set(i, s)} />}
        </div>))}
      <Button small icon="plus" onClick={() => onChange([...days, { date: '', isClosed: true }])}>{t('Add a day', 'أضف يومًا')}</Button>
      {specialProblem(days) && <p className="field-error" role="alert">{t('Every day needs a date, and each date only once.', 'لكل يوم تاريخ، وكل تاريخ مرة واحدة فقط.')}</p>}
    </fieldset>
  )
}
