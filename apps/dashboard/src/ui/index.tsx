'use client'
import { useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Dish, PizzaArt } from '@hbz/ui'
import { allergenNames, halalLabel, halalShort, sceneOf, type Halal, type Pick, type Product, type Text } from '@/lib/api'
import { useMoney, usePick, useT, useWorld } from '@/lib/store'
import { cx } from '@/lib/format'
import { Icon, type IconName } from './icons'

export { Icon, cx }
type Tone = 'primary' | 'dark' | 'quiet' | 'danger' | 'ember'
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; icon?: IconName; wide?: boolean; end?: ReactNode; small?: boolean }
export function Button({ tone = 'quiet', icon, wide, end, small, className, children, ...rest }: ButtonProps) {
  return <button type="button" {...rest} className={cx('btn', `btn-${tone}`, wide && 'btn-wide', small && 'btn-small', className)}>{icon && <Icon name={icon} />}<span>{children}</span>{end !== undefined && <b className="btn-end">{end}</b>}</button>
}
export function IconButton({ icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return <button type="button" {...rest} aria-label={label} title={label} className={cx('icon-btn', className)}><Icon name={icon} /></button>
}

export function Money({ minor, currency, className }: { minor: number; currency?: string; className?: string }) {
  const money = useMoney()
  return <span className={cx('num', className)} dir="ltr">{money(minor, currency)}</span>
}
export type ChipTone = 'plain' | 'good' | 'warn' | 'bad' | 'info' | 'brand' | 'gold'
export function Chip({ tone = 'plain', icon, children }: { tone?: ChipTone; icon?: IconName; children: ReactNode }) {
  return <span className={cx('chip', `chip-${tone}`)}>{icon && <Icon name={icon} size="sm" />}{children}</span>
}
/** Halal is a quiet green mark. Not halal is a solid box that says what is inside. */
export function HalalMark({ halal, short }: { halal: Halal; short?: boolean }) {
  const say = usePick()
  const text = say((short ? halalShort : halalLabel)(halal))
  return halal.status === 'HALAL' ? <span className="halal"><Icon name="check" size="sm" />{text}</span> : <span className={cx('non-halal', !halal.because.length && 'is-unsure')}><Icon name="alert" size="sm" />{text}</span>
}
export function Allergens({ keys }: { keys: string[] }) {
  const t = useT(), say = usePick()
  if (!keys.length) return null
  return <p className="allergens"><b>{t('Contains', 'يحتوي على')}</b> {keys.map((k) => { const n = allergenNames[k]; return n ? say(n) : k }).join(' · ')}</p>
}

export function Pizza({ product, pick, other, className }: { product: Product; pick?: Pick; other?: Product; className?: string }) {
  if (!product.base.crust) return <span className={cx('pizza', className)} aria-hidden="true"><Dish product={product} /></span>
  return <span className={cx('pizza', className)} aria-hidden="true"><PizzaArt scene={sceneOf(product, pick, other)} /></span>
}

export function Field({ label, hint, error, suffix, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null; suffix?: string }) {
  const id = useId()
  return (
    <div className={cx('field', className)}>
      <label htmlFor={id}>{label}</label>
      <div className={cx('input', error && 'input-bad')}><input id={id} {...rest} aria-invalid={!!error} aria-describedby={error || hint ? id + 'h' : undefined} />{suffix && <span dir="auto">{suffix}</span>}</div>
      {(error || hint) && <p id={id + 'h'} className={error ? 'field-error' : 'field-hint'}>{error && <Icon name="alert" size="sm" />}{error || hint}</p>}
    </div>
  )
}
export function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const t = useT()
  return <div className="input search"><Icon name="search" /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} />{value && <IconButton icon="x" label={t('Clear', 'مسح')} onClick={() => onChange('')} />}</div>
}
export function Switch({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx('switch', disabled && 'is-off')}>
      <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" />
    </label>
  )
}
export function Segmented<V extends string | number>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode; count?: number }[]; label: string }) {
  const name = useId()
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => <label key={o.value} className={cx(o.value === value && 'is-on')}><input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />{o.label}{!!o.count && <b className="count">{o.count}</b>}</label>)}
    </div>
  )
}
export function Stepper({ value, min = 0, max = 20, onChange, label }: { value: number; min?: number; max?: number; onChange: (v: number) => void; label: string }) {
  const t = useT()
  return <div className="stepper" role="group" aria-label={label}><IconButton icon="minus" label={t('Less', 'أقل')} disabled={value <= min} onClick={() => onChange(value - 1)} /><output className="num">{value}</output><IconButton icon="plus" label={t('More', 'أكثر')} disabled={value >= max} onClick={() => onChange(value + 1)} /></div>
}

/** Mounted only while open. Escape and a tap outside close it. */
export function Dialog({ title, sub, onClose, side, wide, footer, children }: { title: string; sub?: ReactNode; onClose: () => void; side?: boolean; wide?: boolean; footer?: ReactNode; children: ReactNode }) {
  const t = useT(), ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} className={cx('dialog', side && 'dialog-side', wide && 'dialog-wide')} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog-in">
        <header className="dialog-head"><div><h2 id={id}>{title}</h2>{sub && <div className="muted">{sub}</div>}</div><IconButton icon="x" label={t('Close', 'إغلاق')} onClick={onClose} /></header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  )
}
/** For everything that cannot be undone: says exactly what will happen, and asks why. */
export function ReasonDialog({ title, effect, action, reasons, onConfirm, onClose, children, ready = true }: { title: string; effect: string; action: string; reasons: Text[]; /** More to choose, above the reasons. */ children?: ReactNode; ready?: boolean; onConfirm: (reason: string) => boolean | Promise<boolean>; onClose: () => void }) {
  const t = useT(), say = usePick()
  const [reason, setReason] = useState(''), [busy, setBusy] = useState(false)
  return (
    <Dialog title={title} onClose={onClose} footer={<><Button onClick={onClose}>{t('Keep it', 'إبقاء')}</Button><Button tone="danger" disabled={busy || !ready || reason.trim().length < 3} onClick={async () => { setBusy(true); const ok = await onConfirm(reason.trim()); setBusy(false); if (ok) onClose() }}>{action}</Button></>}>
      <p className="effect"><Icon name="alert" />{effect}</p>
      {children}
      <div className="wrap">{reasons.map((r) => <button key={r[0]} type="button" className={cx('pill', reason === say(r) && 'is-on')} onClick={() => setReason(say(r))}>{say(r)}</button>)}</div>
      <Field label={t('Reason', 'السبب')} value={reason} onChange={(e) => setReason(e.target.value)} hint={t('Saved in the history with your name.', 'يُحفظ في السجل مع اسمك.')} />
    </Dialog>
  )
}

export function Empty({ icon, mascot, title, children }: { icon?: IconName; mascot?: boolean; title: string; children?: ReactNode }) {
  return <div className="empty">{mascot ? <img src="/brand/mascot.png" alt="" /> : icon && <span className="empty-icon"><Icon name={icon} size="xl" /></span>}<p>{title}</p>{children}</div>
}
export function Skeleton({ rows = 6 }: { rows?: number }) {
  const t = useT()
  return <div className="skeletons" role="status" aria-label={t('Loading', 'جارٍ التحميل')}>{Array.from({ length: rows }, (_, i) => <i key={i} className="skeleton" />)}</div>
}
export function LiveBadge() {
  const t = useT(), { demo } = useWorld()
  return demo.screen === 'offline' ? <span className="live live-off"><i />{t('Offline', 'غير متصل')}</span> : <span className="live"><i />{t('Live', 'مباشر')}</span>
}
export function Avatar({ name, color }: { name: string; color?: number }) {
  return <span className="avatar" style={color === undefined ? undefined : { background: `var(--guest-${color % 8})`, color: 'var(--on-brand)' }} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
}
export function Card({ title, end, children, className }: { title?: ReactNode; end?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={cx('card', className)}>{(title || end) && <header className="card-head"><h2>{title}</h2>{end}</header>}{children}</section>
}
