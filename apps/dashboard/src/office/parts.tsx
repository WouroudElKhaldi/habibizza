'use client'
import type { ReactNode } from 'react'
import { useLang, useMoney, useT } from '@/lib/store'
import { cx } from '@/ui'

export function Page({ intro, end, children }: { intro?: ReactNode; end?: ReactNode; children: ReactNode }) {
  return <div className="office">{(intro || end) && <div className="office-head"><p className="muted">{intro}</p>{end && <div className="wrap">{end}</div>}</div>}{children}</div>
}
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'bad' }) {
  return <div className={cx('stat', tone === 'bad' && 'stat-bad')}><span>{label}</span><b className="num">{value}</b>{note && <small>{note}</small>}</div>
}
/** One series, so one colour and no legend. Every bar names its value; the table holds the same numbers. */
export function DayBars({ days, label }: { days: { at: number; minor: number }[]; label: string }) {
  const t = useT(), [lang] = useLang(), money = useMoney(), max = Math.max(1, ...days.map((d) => d.minor))
  const day = (at: number, long?: boolean) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short' }).format(at)
  return (
    <figure>
      <div className="bars" role="img" aria-label={label}>{days.map((d, i) => <div key={d.at} className={cx('bar', i === days.length - 1 && 'is-today')} tabIndex={0}><span className="tip"><b className="num" dir="ltr">{money(d.minor)}</b>{day(d.at, true)}</span><span className="bar-value num" dir="ltr">{money(Math.round(d.minor / 100) * 100).replace('.00', '')}</span><i style={{ height: `${(d.minor / max) * 100}%` }} /><span>{i === days.length - 1 ? t('Today', 'اليوم') : day(d.at)}</span></div>)}</div>
      <details><summary className="small">{t('Show as a table', 'اعرض كجدول')}</summary><table><tbody>{days.map((d) => <tr key={d.at}><td>{day(d.at, true)}</td><td className="end num" dir="ltr">{money(d.minor)}</td></tr>)}</tbody></table></details>
    </figure>
  )
}
export function Ranked({ rows }: { rows: { key: string; name: ReactNode; size: number; value: ReactNode }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.size))
  return <ol className="ranked">{rows.map((r) => <li key={r.key}><span>{r.name}</span><b className="num">{r.value}</b><i><i style={{ width: `${(r.size / max) * 100}%` }} /></i></li>)}</ol>
}
