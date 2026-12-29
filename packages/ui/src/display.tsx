import type { ReactNode } from 'react'
import { halalLabel, halalShort, pick, type Halal, type Lang } from '@hbz/shared'
import { Icon, type IconName } from './Icon'

/** Halal is a calm outline, not halal is a solid block with a stop sign and the reason, not confirmed is an outline that asks to be read: never colour alone. */
export function HalalMark({ halal, lang, full }: { halal: Halal; lang: Lang; full?: boolean }) {
  const [look, icon] = halal.status === 'HALAL' ? ['yes', 'check'] as const : halal.because.length ? ['no', 'no'] as const : ['unsure', 'info'] as const
  return <span className={`ui-halal ui-halal-${look}`}><Icon name={icon} size="sm" /><span>{pick(lang, full ? halalLabel(halal) : halalShort(halal))}</span></span>
}
/** `alone`: no written name beside it, so the picture itself says the name. */
export function Avatar({ name, color, small, alone }: { name: string; color: number; small?: boolean; alone?: boolean }) {
  return <span className={`ui-avatar${small ? ' ui-avatar-small' : ''}`} style={{ background: `var(--guest-${color % 8})` }} {...(alone ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}>{[...name][0]?.toUpperCase()}</span>
}
export function Notice({ icon, tone = 'info', children, action }: { icon: IconName; tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; action?: ReactNode }) {
  return <div className={`ui-notice ui-notice-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}><Icon name={icon} /><div>{children}</div>{action}</div>
}
export function Empty({ art, title, text, action }: { art?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return <div className="ui-empty">{art}<h2>{title}</h2>{text && <p>{text}</p>}{action}</div>
}
export function Skeleton({ count = 4 }: { count?: number }) {
  return <div className="ui-skeletons" aria-hidden="true">{Array.from({ length: count }, (_, i) => <div key={i} className="ui-skeleton" />)}</div>
}
/** Steps with their names always visible. `at` is the current step; everything before it is done. */
export function Steps({ names, at, label }: { names: string[]; at: number; label: string }) {
  return <ol className="ui-steps" aria-label={label}>{names.map((n, i) => <li key={n} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i />{n}</li>)}</ol>
}
export function Meter({ parts, label }: { parts: { value: number; tone: 'paid' | 'held' }[]; label: string }) {
  return <div className="ui-meter" role="img" aria-label={label}>{parts.map((p) => <i key={p.tone} className={p.tone} style={{ inlineSize: `${Math.min(100, Math.max(0, p.value * 100))}%` }} />)}</div>
}
export function Snack({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="ui-snack" role="status"><span>{children}</span>{action}</div>
}
