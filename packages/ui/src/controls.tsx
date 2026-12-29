import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>
export function Button({ look = 'primary', price, icon, busy, children, disabled, ...rest }: ButtonProps & { look?: 'primary' | 'dark' | 'quiet' | 'danger'; price?: ReactNode; icon?: IconName; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`ui-button ui-button-${look}${price !== undefined ? ' ui-button-split' : ''}`}>
      <span className="ui-button-text">{icon && <Icon name={icon} />}{children}</span>
      {price !== undefined && <span className="ui-num">{price}</span>}
      {busy && <span className="ui-spinner" />}
    </button>
  )
}
export function IconButton({ icon, label, look = 'plain', ...rest }: ButtonProps & { icon: IconName; label: string; look?: 'plain' | 'filled' | 'dark' }) {
  return <button type="button" {...rest} aria-label={label} title={label} className={`ui-iconbutton ui-iconbutton-${look}`}><Icon name={icon} size="lg" /></button>
}
export function Pill({ on, children, ...rest }: ButtonProps & { on: boolean }) {
  return <button type="button" {...rest} aria-pressed={on} className="ui-pill"><span>{children}</span></button>
}
/** One choice out of a few. */
export function Segmented<K extends string>({ label, value, options, onChange }: { label: string; value: K; options: { key: K; text: ReactNode; hint?: ReactNode }[]; onChange: (k: K) => void }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className="ui-segmented">
      {options.map((o) => (
        <label key={o.key}>
          <input type="radio" name={name} checked={o.key === value} onChange={() => onChange(o.key)} />
          <span><b>{o.text}</b>{o.hint && <small>{o.hint}</small>}</span>
        </label>
      ))}
    </div>
  )
}
export function TextField({ label, error, hint, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & { label: string; error?: string; hint?: string }) {
  const id = useId()
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...rest} aria-invalid={!!error} aria-describedby={error || hint ? id + 'n' : undefined} />
      {(error || hint) && <p id={id + 'n'} role={error ? 'alert' : undefined} className={error ? 'ui-field-error' : ''}>{error && <Icon name="warn" size="sm" />}{error ?? hint}</p>}
    </div>
  )
}
export function Stepper({ value, min = 1, max = 20, onChange, less, more, bin }: { value: number; min?: number; max?: number; onChange: (n: number) => void; less: string; more: string; bin?: boolean }) {
  return (
    <div className="ui-stepper">
      <IconButton icon={bin && value === 1 ? 'bin' : 'minus'} label={less} disabled={value <= (bin ? 0 : min)} onClick={() => onChange(value - 1)} />
      <output className="ui-num">{value}</output>
      <IconButton icon="plus" label={more} disabled={value >= max} onClick={() => onChange(value + 1)} />
    </div>
  )
}
